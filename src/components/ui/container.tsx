import { cn } from "@/lib/utils";

export const publicContainerClassName = "mx-auto w-full max-w-[1520px] px-5 sm:px-7 lg:px-10 2xl:px-12";

export function Container({
  children,
  className,
  as: Element = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "section" | "nav";
}) {
  return <Element className={cn(publicContainerClassName, className)}>{children}</Element>;
}
