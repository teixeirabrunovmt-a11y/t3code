import { useGT } from "gt-react";
import { NotebookPenIcon } from "lucide-react";

import { SidebarPageButton } from "../components/sidebar/SidebarPageButton";

export function NotesButton() {
  const gt = useGT();
  return (
    <SidebarPageButton
      to="/notes"
      keyCode="KeyN"
      icon={<NotebookPenIcon aria-hidden />}
      name={gt`Notes`}
      openLabel={gt`Open Notes (Alt+N)`}
      closeLabel={gt`Close Notes (Alt+N)`}
    />
  );
}
