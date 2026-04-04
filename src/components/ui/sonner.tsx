"use client"

import { Toaster as Sonner, ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      style={
        {
          "--normal-bg": "#111827",
          "--normal-text": "#f3f4f6",
          "--normal-border": "#374151",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
