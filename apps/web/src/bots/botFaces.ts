import { msg } from "gt-react";

import { PROJECT_EMOJI_CATEGORIES } from "../projectIconOptions";

const CHARACTERS: (typeof PROJECT_EMOJI_CATEGORIES)[number] = {
  label: msg({ context: "emoji picker section" })`Characters`,
  emojis: [
    { emoji: "🦊", label: msg("Fox") },
    { emoji: "🐙", label: msg("Octopus") },
    { emoji: "🦉", label: msg("Owl") },
    { emoji: "🤠", label: msg("Cowboy") },
    { emoji: "👻", label: msg("Ghost") },
    { emoji: "🐸", label: msg("Frog") },
    { emoji: "🧙", label: msg("Mage") },
    { emoji: "👾", label: msg("Alien monster") },
    { emoji: "🐼", label: msg("Panda") },
    { emoji: "🥷", label: msg("Ninja") },
    { emoji: "🦄", label: msg("Unicorn") },
    { emoji: "🐝", label: msg("Honeybee") },
    { emoji: "🤖", label: msg("Robot") },
    { emoji: "🐱", label: msg("Cat") },
    { emoji: "🐶", label: msg("Dog") },
    { emoji: "🦁", label: msg("Lion") },
    { emoji: "🐧", label: msg("Penguin") },
    { emoji: "🐯", label: msg("Tiger") },
    { emoji: "🐨", label: msg("Koala") },
    { emoji: "🦖", label: msg("Dinosaur") },
    { emoji: "🐢", label: msg("Turtle") },
    { emoji: "👽", label: msg("Alien") },
    { emoji: "🧑‍🚀", label: msg("Astronaut") },
    { emoji: "🕵️", label: msg("Detective") },
    { emoji: "🧑‍🎨", label: msg("Artist") },
    { emoji: "🧑‍🔬", label: msg("Scientist") },
    { emoji: "🎃", label: msg("Jack-o-lantern") },
    { emoji: "😎", label: msg("Sunglasses") },
  ],
};

const characterEmojis = new Set(CHARACTERS.emojis.map((option) => option.emoji));

/** Faces first, then the project icons' emojis without repeating a face. */
export const BOT_EMOJI_CATEGORIES: typeof PROJECT_EMOJI_CATEGORIES = [
  CHARACTERS,
  ...PROJECT_EMOJI_CATEGORIES.map((category) => ({
    ...category,
    emojis: category.emojis.filter((option) => !characterEmojis.has(option.emoji)),
  })).filter((category) => category.emojis.length > 0),
];

/** The first character no bot uses yet. */
export function unusedBotEmoji(used: readonly (string | null)[]): string {
  const free = CHARACTERS.emojis.find((option) => !used.includes(option.emoji));
  return (free ?? CHARACTERS.emojis[0]!).emoji;
}
