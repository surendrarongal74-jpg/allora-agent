import { Float, MeshDistortMaterial, Sparkles } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";

function Blob({ color }) {
  const mesh = useRef();
  useFrame(({ pointer, clock }) => {
    if (!mesh.current) return;
    mesh.current.rotation.x += (pointer.y * 0.6 - mesh.current.rotation.x) * 0.05;
    mesh.current.rotation.y += (pointer.x * 0.8 - mesh.current.rotation.y) * 0.05;
    mesh.current.position.y = Math.sin(clock.elapsedTime * 0.8) * 0.12;
  });
  return (
    <Float speed={1.6} rotationIntensity={0.6} floatIntensity={1.2}>
      <mesh ref={mesh} scale={1.7}>
        <icosahedronGeometry args={[1, 24]} />
        <MeshDistortMaterial color={color} roughness={0.15} metalness={0.6} distort={0.42} speed={2.2} />
      </mesh>
    </Float>
  );
}

function Rings({ color }) {
  const group = useRef();
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.z += delta * 0.15;
  });
  return (
    <group ref={group}>
      {[2.6, 3.2].map((radius) => (
        <mesh key={radius} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[radius, 0.008, 16, 160]} />
          <meshBasicMaterial color={color} transparent opacity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

export default function Hero3D({ color }) {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <pointLight position={[-4, -2, -3]} intensity={30} color={color} />
      <Blob color={color} />
      <Rings color={color} />
      <Sparkles count={120} scale={9} size={2.2} speed={0.4} color={color} />
    </Canvas>
  );
}
