import { Heart } from "lucide-react";
export default function Like({
  event,
  favourites,
  toggleFavourite,
  large = false,
}) {
  const active = favourites.includes(event.id);
  return (
    <button
      type="button"
      className={
        "like glass" + (active ? " liked" : "") + (large ? " large" : "")
      }
      aria-label={(active ? "Unsave " : "Save ") + event.title}
      aria-pressed={active}
      title={active ? "Remove from saved" : "Save on this device"}
      onClick={() => toggleFavourite(event)}
    >
      <Heart fill={active ? "currentColor" : "none"} size={large ? 21 : 18} />
    </button>
  );
}
