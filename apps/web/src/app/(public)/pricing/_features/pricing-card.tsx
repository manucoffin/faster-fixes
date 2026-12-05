import type { PlanFeature } from "@/app/_domains/subscription";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Check, Gift } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import * as React from "react";

type PricingCardProps = {
  title: string;
  description: string;
  price: number;
  badge?: string;
  freeTrialDays?: number;
  features: PlanFeature[];
  children: React.ReactNode;
  variant?: "default" | "highlighted";
};

export function PricingCard({
  title,
  description,
  price,
  badge,
  freeTrialDays,
  features,
  children,
  variant = "default",
}: PricingCardProps) {
  const isHighlighted = variant === "highlighted";

  return (
    <Card
      className={`relative w-full ${
        isHighlighted
          ? "border-2 border-primary shadow-xl"
          : "border-2 border-muted"
      }`}
    >
      {badge && (
        <div className="absolute inset-x-0 -top-3 flex justify-center">
          <Badge variant="default" className="text-xs">
            {badge}
          </Badge>
        </div>
      )}
      <CardContent className="flex h-full flex-col">
        <div className="mb-6">
          <div className="mb-2">
            <h3 className="text-3xl font-bold capitalize">{title}</h3>
          </div>
          <p className="text-start text-sm text-foreground">{description}</p>
        </div>

        <div className="mb-2 flex items-baseline gap-1">
          <span className="text-5xl font-bold text-foreground">${price}</span>
          <span className="text-sm text-muted-foreground">/month</span>
        </div>

        {freeTrialDays && (
          <div className="mb-6 flex items-center gap-2 text-muted-foreground">
            <Gift className="size-4" /> {freeTrialDays}-day free trial, no
            commitment
          </div>
        )}

        <div className="mt-4 mb-6 w-full">{children}</div>

        <div className="flex h-full flex-col justify-between gap-4">
          <div className="flex flex-col gap-3 text-left">
            {features.map((feature) => (
              <div key={feature.id} className="flex items-start gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                <span
                  className={`text-sm ${
                    feature.highlighted
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {feature.href ? (
                    <Link
                      href={feature.href as Route}
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      {feature.label}
                    </Link>
                  ) : (
                    feature.label
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
