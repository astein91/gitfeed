interface DiagramBlockProps {
  diagram: string;
}

export function DiagramBlock({ diagram }: DiagramBlockProps) {
  return (
    <div className="rounded-lg bg-zinc-900 border border-zinc-800 p-4 overflow-x-auto">
      <pre className="text-xs text-emerald-300 font-mono leading-relaxed whitespace-pre">
        {diagram}
      </pre>
    </div>
  );
}
