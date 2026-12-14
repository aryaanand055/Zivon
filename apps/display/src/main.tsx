import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";

// Phase 0 spike: isometric orthographic scene. Characters (GLB) arrive in phase 5.
createRoot(document.getElementById("root")!).render(
  <Canvas orthographic camera={{ position: [10, 10, 10], zoom: 60 }} style={{ height: "100vh" }}>
    <ambientLight intensity={0.8} />
    <mesh><boxGeometry /><meshStandardMaterial color="orange" /></mesh>
  </Canvas>
);
