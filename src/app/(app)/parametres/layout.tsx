import { EnTete } from "@/components/page";
import { SousNavigation } from "@/components/sous-navigation";

export default function LayoutParametres({ children }: { children: React.ReactNode }) {
  return (
    <>
      <EnTete titre="Paramètres" />
      <SousNavigation />
      {children}
    </>
  );
}
