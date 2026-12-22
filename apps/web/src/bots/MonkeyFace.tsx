import { monkeyArt, type MonkeyId } from "./monkeys";

/**
 * What the face acts out. `still` moves only under the pointer; `lively` breathes, blinks and looks
 * around, so keep it for one large face at a time.
 */
export type MonkeyMotion = "still" | "lively" | "working" | "attention" | "done" | "sleeping";

const LAYER_CLASS_NAME = "absolute inset-0 size-full max-w-none";

export function MonkeyFace({
  monkey,
  motion = "still",
}: {
  monkey: MonkeyId;
  motion?: MonkeyMotion;
}) {
  const art = monkeyArt(monkey);
  return (
    // A new motion starts over, so finishing again plays again.
    <span key={motion} data-monkey-motion={motion} className="monkey-face relative block size-full">
      <img alt="" draggable={false} src={art.face} className={LAYER_CLASS_NAME} />
      {motion === "working" || motion === "done"
        ? art.light.map((src, index) => (
            <img
              key={src}
              alt=""
              draggable={false}
              src={src}
              className={`monkey-light ${LAYER_CLASS_NAME}`}
              style={{ animationDelay: `${index * 0.16}s` }}
            />
          ))
        : null}
      <img
        alt=""
        draggable={false}
        src={art.eyes}
        className={`monkey-eyes ${LAYER_CLASS_NAME}`}
        style={{ transformOrigin: `50% ${art.eyeLine}` }}
      />
    </span>
  );
}
