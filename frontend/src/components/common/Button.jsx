import React from "react";

const VARIANTS = {
  primary:
    "bg-accent text-bg-primary hover:bg-accent-hover font-medium border border-transparent",
  secondary:
    "bg-surface-elevated text-text-primary hover:bg-border/70 border border-border",
  ghost:
    "bg-transparent text-text-secondary hover:text-text-primary hover:bg-surface border border-transparent",
  danger:
    "bg-error/15 text-error hover:bg-error/25 border border-error/40",
};

const SIZES = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-sm",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  disabled = false,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
