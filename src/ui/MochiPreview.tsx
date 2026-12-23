import type { AccessoryId } from "../game/progression";
import type { MochiExpression } from "../scene/Mochi";

const EXPRESSIONS: { id: MochiExpression; label: string }[] = [
  { id: "neutral", label: "Neutral" },
  { id: "happy", label: "Happy" },
  { id: "excited", label: "Excited" },
  { id: "sleepy", label: "Sleepy" },
  { id: "surprised", label: "Surprised" },
  { id: "blink", label: "Blink" },
];

const ACCESSORIES: { id: AccessoryId | null; label: string }[] = [
  { id: null, label: "None" },
  { id: "flower_crown", label: "Crown" },
  { id: "glasses", label: "Glasses" },
  { id: "wizard_hat", label: "Hat" },
];

interface MochiPreviewProps {
  expression: MochiExpression;
  accessory: AccessoryId | null;
  onExpression: (expression: MochiExpression) => void;
  onAccessory: (accessory: AccessoryId | null) => void;
}

/** Dev-only preview bar for checking Mochi's morph expressions and wardrobe fit. */
export function MochiPreview({
  expression,
  accessory,
  onExpression,
  onAccessory,
}: MochiPreviewProps) {
  return (
    <div className="mochi-preview" aria-label="Mochi preview controls">
      <div className="mochi-preview__row">
        {EXPRESSIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="mochi-preview__button"
            aria-pressed={expression === item.id}
            onClick={() => onExpression(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mochi-preview__row">
        {ACCESSORIES.map((item) => (
          <button
            key={item.label}
            type="button"
            className="mochi-preview__button"
            aria-pressed={accessory === item.id}
            onClick={() => onAccessory(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
