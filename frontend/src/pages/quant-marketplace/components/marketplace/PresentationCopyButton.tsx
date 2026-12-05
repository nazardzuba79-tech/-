import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

export function PresentationCopyButton({ strategyName }: { strategyName: string }) {
  return (
    <button
      type="button"
      className="qx-copy-preview"
      aria-label="Копировать бота"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toast.success(`Вы начали копировать бота ${strategyName}`, {
          id: "copy-bot-notice",
          style: { minHeight: 76 },
        });
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <span>Копировать бота</span>
      <ArrowUpRight size={17} aria-hidden="true" />
    </button>
  );
}
