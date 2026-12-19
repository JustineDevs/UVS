type IconProps = { className?: string };

const base = "inline-block shrink-0 fill-none stroke-current stroke-[1.75px]";

export function IconBag({
  className = "h-[22px] w-[22px] sm:h-6 sm:w-6",
}: IconProps) {
  return (
    <svg className={`${base} ${className}`} viewBox="0 0 24 24" aria-hidden>
      <path d="M6 9V6a6 6 0 1 1 12 0v3" />
      <path d="M4 9h16l-1.2 11H5.2L4 9Z" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPerson({
  className = "h-[22px] w-[22px] sm:h-6 sm:w-6",
}: IconProps) {
  return (
    <svg className={`${base} ${className}`} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
      <path d="M4 20a8 8 0 0 1 16 0" strokeLinecap="round" />
    </svg>
  );
}
