import DisplayControls from "@/components/DisplayControls";

export default function LicenceLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<DisplayControls floating /></>;
}
