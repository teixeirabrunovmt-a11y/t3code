import { useEffect, useRef } from "react";

import { useMediaQuery } from "../hooks/useMediaQuery";
import type { SpaceColor } from "../spaces/spacesStore";
import {
  helmetImage,
  helmetPolygons,
  movesAt,
  paintHelmet,
  type CaptainMotion,
} from "./captainHelmet";

const FRAME_MS = 50;

function MovingHelmet({
  color,
  motion,
  pixels,
}: {
  color: SpaceColor;
  motion: CaptainMotion;
  pixels: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draws the turning head on a canvas, frame by frame
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    let start: number | null = null;
    let last = Number.NEGATIVE_INFINITY;
    let frame = 0;
    const draw = (now: number) => {
      start ??= now;
      const seconds = (now - start) / 1000;
      if (now - last >= FRAME_MS) {
        last = now;
        paintHelmet(context, helmetPolygons(color, motion, seconds, pixels < 40));
        if (!movesAt(motion, seconds)) return;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [color, motion, pixels]);
  const size = Math.round(pixels * Math.max(2, window.devicePixelRatio));
  return <canvas ref={canvasRef} width={size} height={size} className="block size-full" />;
}

/** A captain's face. `pixels` is its size on screen; it moves unless the system asks for less motion. */
export function CaptainMark({
  color,
  motion = "still",
  pixels,
}: {
  color: SpaceColor;
  motion?: CaptainMotion;
  pixels: number;
}) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const moves = !reducedMotion && movesAt(motion, 0);
  return (
    <span data-captain-motion={motion} className="block size-full">
      {moves ? (
        // A new motion starts over, so finishing again plays again.
        <MovingHelmet key={motion} color={color} motion={motion} pixels={pixels} />
      ) : (
        <img
          alt=""
          draggable={false}
          src={helmetImage(color, motion, pixels < 40)}
          className="block size-full max-w-none"
        />
      )}
    </span>
  );
}
