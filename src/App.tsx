import { Grid, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'

// Starting point only: one built-in basic shape, a key light and a fill, and
// orbit controls. MVP features (GLB loading, clay, value steps, focal length)
// are listed in PLAN.md.
export default function App() {
  return (
    <Canvas shadows camera={{ position: [3, 2, 4], fov: 40 }}>
      <color attach="background" args={['#2a2a2a']} />

      {/* Key light: warm, casts the shadows that define the form. */}
      <directionalLight
        position={[4, 6, 3]}
        intensity={2.5}
        color="#fff1dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      {/* Fill: weak and cool, lifts the shadow side. */}
      <hemisphereLight args={['#c9dcff', '#3a3530', 0.4]} />

      <mesh position={[0, 1, 0]} castShadow receiveShadow>
        <sphereGeometry args={[1, 64, 64]} />
        <meshStandardMaterial color="#b8b8b8" roughness={0.9} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <shadowMaterial opacity={0.35} />
      </mesh>
      <Grid
        args={[20, 20]}
        cellColor="#444"
        sectionColor="#555"
        fadeDistance={25}
        infiniteGrid
      />

      <OrbitControls makeDefault target={[0, 1, 0]} />
    </Canvas>
  )
}
