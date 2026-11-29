import React from "react";

export default function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-border rounded-md bg-bg-secondary/60">
      {Icon && (
        <div className="w-11 h-11 rounded-full bg-surface flex items-center justify-center border border-border mb-4">
          <Icon className="w-5 h-5 text-accent" />
        </div>
      )}
      <h3 className="font-serif text-xl text-text-primary mb-2">{title}</h3>
      {description && (
        <p className="text-sm text-text-secondary max-w-md mb-6 leading-relaxed">{description}</p>
      )}
      {action}
    </div>
  );
}
