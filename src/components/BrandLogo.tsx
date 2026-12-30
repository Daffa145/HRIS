interface BrandLogoProps {
  systemName: string;
  logoUrl?: string | null;
  dark?: boolean;
  subtitle?: string;
}

export function BrandLogo({
  systemName,
  logoUrl,
  dark = false,
  subtitle,
}: BrandLogoProps) {
  const initial = systemName.trim().charAt(0).toUpperCase() || "H";

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={systemName}
          className="h-8 w-8 shrink-0 rounded-md object-contain bg-white border border-slate-200/70 p-0.5"
        />
      ) : (
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-bold text-xs ${
            dark ? "bg-white text-slate-900" : "bg-slate-900 text-white"
          }`}
        >
          {initial}
        </span>
      )}
      <div className="min-w-0">
        <div
          className={`truncate font-semibold text-sm leading-tight ${
            dark ? "text-white" : "text-slate-900"
          }`}
        >
          {systemName}
        </div>
        {subtitle && (
          <div
            className={`truncate text-[10px] ${
              dark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
