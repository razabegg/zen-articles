import DisplayControls from "@/components/DisplayControls";

export default function GuidesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<DisplayControls floating /></>;
}
