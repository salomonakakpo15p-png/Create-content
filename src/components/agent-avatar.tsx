"use client";

import { useEffect, useState } from "react";
import { Style, Avatar } from "@dicebear/core";
import adventurerDefinition from "@dicebear/styles/adventurer.json";

const style = new Style(adventurerDefinition);

interface AgentAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

export function AgentAvatar({ seed, size = 80, className = "" }: AgentAvatarProps) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    const avatar = new Avatar(style, {
      seed,
      size,
    });
    setSvg(avatar.toString());
  }, [seed, size]);

  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: svg }}
      style={{ width: size, height: size }}
    />
  );
}
