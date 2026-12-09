"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

type BrandMarkProps = {
  onClick?: () => void;
  style?: CSSProperties;
};

export default function BrandMark({ onClick, style }: BrandMarkProps) {
  return (
    <Link className="app-brand" href="/" prefetch onClick={onClick} style={style}>
      <span className="app-brand-icon">
        <Image src="/exam-odia-logo.png" alt="Exam Odia logo" className="app-brand-img" width={42} height={42} priority />
      </span>
      <span className="app-brand-text">
        <span className="app-brand-title">
          EXAM <span>ODIA</span>
        </span>
        <span className="app-brand-sub">PREPARE · PRACTICE · PERFORM</span>
      </span>
    </Link>
  );
}
