"use client";
import { Float, MeshDistortMaterial, Sparkles } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh } from "three";

function Blob({ color }: { color: string }) {
  const mesh = useRef<Mesh>(null);
  useFrame(({ pointer }) => {
    if (!mesh.current) return;
    mesh.current.rotation.x += (pointer.y * 0.6 - mesh.current.rotation.x) * 0.05;
    mesh.current.rotation.y += (pointer.x * 0.8 - mesh.current.rotation.y) * 0.05;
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

export default function Hero3D({ color }: { color: string }) {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 45 }} dpr={[1, 2]}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <pointLight position={[-4, -2, -3]} intensity={30} color={color} />
      <Blob color={color} />
      <Sparkles count={120} scale={9} size={2.2} speed={0.4} color={color} />
    </Canvas>
  );
}
