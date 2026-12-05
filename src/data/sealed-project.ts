import type { ProjectState } from "../domain/model";
import { deserializeProject, serializeProject } from "./project-store";

export const SEALED_FORMAT = "IEC62368-SEALED-1";
const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

type WrappedKey = { salt: string; iv: string; data: string };
export type SealedEnvelope = {
  format: typeof SEALED_FORMAT;
  kdf: "PBKDF2-SHA256";
  iterations: number;
  projectId: string;
  caseKey: WrappedKey;
  recoveryKey: WrappedKey;
  contentIv: string;
  content: string;
};
export type UnlockedCase = { envelope: SealedEnvelope; key: CryptoKey; project: ProjectState };

function bytesToBase64(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    text += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return btoa(text);
}

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

function asBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function passwordKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: asBuffer(salt), iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function wrapKey(raw: Uint8Array, password: string): Promise<WrappedKey> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await passwordKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv: asBuffer(iv) }, key, asBuffer(raw));
  return { salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(data)) };
}

async function unwrapKey(slot: WrappedKey, password: string, iterations: number): Promise<CryptoKey> {
  const key = await passwordKey(password, base64ToBytes(slot.salt), iterations);
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: asBuffer(base64ToBytes(slot.iv)) },
    key,
    asBuffer(base64ToBytes(slot.data)),
  );
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function recoveryPassword(): string {
  const value = import.meta.env.VITE_CASE_RECOVERY_PASSWORD;
  if (!value) throw new Error("此版本未設定備用解鎖密碼，無法結案。");
  return value;
}

export function parseSealedEnvelope(raw: string): SealedEnvelope | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== "object" || !("format" in value) || value.format !== SEALED_FORMAT) return null;
  const item = value as Partial<SealedEnvelope>;
  if (item.kdf !== "PBKDF2-SHA256" || item.iterations !== ITERATIONS || !item.projectId ||
      !item.caseKey || !item.recoveryKey || !item.contentIv || !item.content) {
    throw new Error("加密案件檔格式不完整。");
  }
  return item as SealedEnvelope;
}

export async function resealProject(envelope: SealedEnvelope, key: CryptoKey, project: ProjectState): Promise<SealedEnvelope> {
  if (project.id !== envelope.projectId) throw new Error("案件識別不符，未寫入加密檔。");
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asBuffer(iv), additionalData: encoder.encode(envelope.projectId) },
    key,
    encoder.encode(serializeProject(project)),
  );
  return { ...envelope, contentIv: bytesToBase64(iv), content: bytesToBase64(new Uint8Array(data)) };
}

export async function sealProject(project: ProjectState, password: string): Promise<UnlockedCase> {
  if (!password) throw new Error("請輸入案件密碼。");
  const backupPassword = recoveryPassword();
  const raw = randomBytes(32);
  const key = await crypto.subtle.importKey("raw", asBuffer(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  const envelope = await resealProject({
    format: SEALED_FORMAT,
    kdf: "PBKDF2-SHA256",
    iterations: ITERATIONS,
    projectId: project.id,
    caseKey: await wrapKey(raw, password),
    recoveryKey: await wrapKey(raw, backupPassword),
    contentIv: "",
    content: "",
  }, key, project);
  raw.fill(0);
  return { envelope, key, project };
}

export async function unlockProject(envelope: SealedEnvelope, password: string): Promise<UnlockedCase> {
  if (!password) throw new Error("請輸入解鎖密碼。");
  for (const slot of [envelope.caseKey, envelope.recoveryKey]) {
    try {
      const key = await unwrapKey(slot, password, envelope.iterations);
      const data = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: asBuffer(base64ToBytes(envelope.contentIv)), additionalData: encoder.encode(envelope.projectId) },
        key,
        asBuffer(base64ToBytes(envelope.content)),
      );
      const project = deserializeProject(decoder.decode(data));
      if (project.id !== envelope.projectId) throw new Error("案件識別不符。");
      return { envelope, key, project };
    } catch { /* Try the second authorized password. */ }
  }
  throw new Error("密碼錯誤或加密案件檔已損壞。");
}
