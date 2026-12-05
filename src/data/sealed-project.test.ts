// @ts-expect-error Browser tsconfig intentionally does not include Node declarations.
import { webcrypto } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { newProject } from "../domain/model";
import { parseSealedEnvelope, resealProject, sealProject, unlockProject } from "./sealed-project";

beforeAll(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("VITE_CASE_RECOVERY_PASSWORD", "test-recovery-only");
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("sealed project", () => {
  it("opens with either password and keeps project content out of the file text", async () => {
    const project = { ...newProject(), fileName: "private-case.iecproj" };
    const sealed = await sealProject(project, "case-password");
    const text = JSON.stringify(sealed.envelope);
    expect(text).not.toContain(project.fileName);
    expect(text).not.toContain("case-password");
    expect(parseSealedEnvelope(text)).not.toBeNull();
    expect((await unlockProject(sealed.envelope, "case-password")).project).toEqual(project);
    expect((await unlockProject(sealed.envelope, "test-recovery-only")).project).toEqual(project);
    await expect(unlockProject(sealed.envelope, "incorrect")).rejects.toThrow("密碼錯誤");
  });

  it("encrypts edits again without changing the two unlock methods", async () => {
    const project = newProject();
    const sealed = await sealProject(project, "case-password");
    const updated = { ...project, fileName: "changed.iecproj" };
    const envelope = await resealProject(sealed.envelope, sealed.key, updated);
    expect(envelope.content).not.toBe(sealed.envelope.content);
    expect((await unlockProject(envelope, "case-password")).project.fileName).toBe("changed.iecproj");
    expect((await unlockProject(envelope, "test-recovery-only")).project.fileName).toBe("changed.iecproj");
  });
});
