import { ArrowUpRight } from "lucide-react";
import { useToast } from "../../../../lib/toast";

export function PresentationCopyButton({ strategyName }: { strategyName: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="qx-copy-preview"
      aria-label="Копировать бота"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toast.info(`Вы начали копировать бота ${strategyName}`);
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <span>Копировать бота</span>
      <ArrowUpRight size={17} aria-hidden="true" />
    </button>
  );
}
