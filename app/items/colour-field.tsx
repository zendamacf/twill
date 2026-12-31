import { COLOURS } from "@/lib/items";

const FABRIC: Record<(typeof COLOURS)[number], string> = {
  Black: "#17171a",
  White: "#ffffff",
  Cream: "#f1e8cf",
  Beige: "#d8c3a0",
  Tan: "#b98a56",
  Brown: "#6b4429",
  Grey: "#8b8e94",
  Navy: "#1f2a52",
  Blue: "#3767c4",
  Green: "#2f7d4f",
  Olive: "#6f7232",
  Yellow: "#f0c82e",
  Orange: "#e5761f",
  Red: "#c62f2b",
  Burgundy: "#722034",
  Pink: "#ec8fab",
  Purple: "#70479c",
  Silver: "linear-gradient(135deg, #8f959e, #eef0f3 50%, #9aa0a9)",
  Gold: "linear-gradient(135deg, #8d6a1f, #f4dc8c 50%, #a47d26)",
  Multicolour: "conic-gradient(#c62f2b, #f0c82e, #2f7d4f, #3767c4, #70479c, #c62f2b)",
};

/** Swatches of fabric. The chosen colour is also named, so that it never rests on the shade alone. */
export function ColourField({
  value,
  onChange,
  saved,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A colour from before these were a list, which stays selectable. */
  saved: string;
}) {
  const options = ["", ...(saved ? [saved] : []), ...COLOURS];

  return (
    <fieldset>
      <legend>
        Colour <small>{value || "optional"}</small>
      </legend>
      <div className="swatches">
        {options.map((name) => (
          <label key={name} title={name || "Not set"}>
            <input type="radio" name="colour" value={name} checked={value === name} onChange={() => onChange(name)} />
            <span className="ring">
              <span
                className={name in FABRIC ? "swatch" : "swatch unknown"}
                style={{ background: FABRIC[name as keyof typeof FABRIC] }}
              />
            </span>
            <span className="hidden">{name || "Not set"}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
