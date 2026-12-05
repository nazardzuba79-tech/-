import { ArrowUpRight } from "lucide-react";
import { useToast } from "../../../../lib/toast";

export function PresentationCopyButton() {
  const toast = useToast();
  return (
    <button
      type="button"
      className="qx-copy-preview"
      aria-label="Копировать бота"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toast.info("Бот копируется");
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <span>Копировать бота</span>
      <ArrowUpRight size={17} aria-hidden="true" />
    </button>
  );
}
