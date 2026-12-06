import { FileDown, FileText, FileUp, LockKeyhole, RotateCcw } from "lucide-react";
import { Button } from "./ui";

export interface ProjectToolbarActionsProps {
  onCloseCase: () => void;
  onReset: () => void;
  onImport: () => void;
  onExport: () => void;
  onExportWord: () => void;
  canExportWord: boolean;
}

export function ProjectToolbarActions({ onCloseCase, onReset, onImport, onExport, onExportWord, canExportWord }: ProjectToolbarActionsProps) {
  return <>
    <Button className="close-case-button" onClick={onCloseCase}><LockKeyhole size={17} />結案</Button>
    <Button className="button-ghost reset-case-button" onClick={onReset}><RotateCcw size={15} />重置</Button>
    <Button className="button-ghost" onClick={onImport}><FileUp size={15} />匯入</Button>
    <Button className="button-ghost" onClick={onExport}><FileDown size={15} />匯出</Button>
    <Button disabled={!canExportWord} onClick={onExportWord}><FileText size={15} />匯出 Word</Button>
  </>;
}
