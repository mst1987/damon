"use client";

import { useState } from "react";

import { Icon } from "@/components/icon";

/** Ein kurzer Text zum Mitnehmen, etwa eine Adresse. */
export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="kopierfeld"
      aria-label={`${label} kopieren`}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <code>{value}</code>
      <Icon name={copied ? "haken" : "kopieren"} size={19} />
    </button>
  );
}
