import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-semibold tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06),0_6px_16px_-4px_hsl(var(--primary)/0.45)] hover:brightness-[1.04]",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06),0_6px_16px_-4px_hsl(var(--destructive)/0.45)] hover:brightness-[1.04]",
        outline:
          "border border-border bg-card text-foreground shadow-ios-sm hover:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/70",
        tinted:
          "bg-primary/10 text-primary hover:bg-primary/15",
        ghost:
          "text-foreground hover:bg-accent rounded-lg",
        link: "text-primary underline-offset-4 hover:underline rounded-none",
      },
      size: {
        // Standardized 3-size scale per the design-system cleanup (brief
        // section 5): sm / md / lg, reused everywhere instead of one-off
        // padding combinations. "default" is kept as an alias for "md" for
        // backwards compatibility with existing callers.
        sm: "h-8 px-3 py-1.5 text-sm",
        md: "h-9 px-4 py-2 text-sm",
        default: "h-9 px-4 py-2 text-sm",
        lg: "h-11 px-5 py-2.5 text-sm",
        icon: "h-10 w-10 rounded-full",
        "icon-sm": "h-8 w-8 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
