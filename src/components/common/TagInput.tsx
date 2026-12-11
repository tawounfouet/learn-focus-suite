import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface Props {
  id: string;
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  max?: number;
  describedBy?: string;
}

/** Saisie d'étiquettes : Entrée ou virgule pour ajouter, croix ou Retour arrière pour retirer. */
export function TagInput({
  id,
  value,
  onChange,
  placeholder = "Ajouter puis Entrée",
  max = 10,
  describedBy,
}: Props) {
  const [text, setText] = useState("");

  const add = () => {
    const tag = text.trim().replace(/,$/, "");
    if (!tag) return;
    if (!value.some((v) => v.toLowerCase() === tag.toLowerCase()) && value.length < max)
      onChange([...value, tag]);
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Éléments ajoutés">
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-accent py-1 pl-3 pr-1 text-sm text-accent-foreground"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== tag))}
                className="rounded-full p-0.5 hover:bg-primary/15 focus-ring"
                aria-label={`Retirer ${tag}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={add}
        placeholder={value.length >= max ? `${max} maximum` : placeholder}
        disabled={value.length >= max}
        aria-describedby={describedBy}
        className={cn(value.length >= max && "opacity-60")}
      />
    </div>
  );
}
