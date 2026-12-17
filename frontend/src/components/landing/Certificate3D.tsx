/**
 * Certificate3D.tsx (Landing Page Adapter)
 *
 * Forwards to the unified, production-grade Certificate3D component.
 * Ensures complete backward compatibility across landing components.
 */
import { Certificate3D as UnifiedCertificate3D } from "@/components/certificate/Certificate3D";
import type { Certificate3DProps } from "@/types/certificate3d";

export function Certificate3D(props: Certificate3DProps) {
  return (
    <UnifiedCertificate3D
      size="responsive"
      mode="hero"
      phase="idle"
      interactive={true}
      {...props}
    />
  );
}

export default Certificate3D;
