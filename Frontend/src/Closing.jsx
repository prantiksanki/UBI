import Velaris from '@/components/ui/velaris'

// The hero's blues. Kept outside the component so the shader is not rebuilt on every render.
const COLORS = ['#2a6bff', '#4e9bff', '#1534b8', '#8cc8ff']

export default function Closing() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <section className="closing">
      <Velaris bg="#0b1b5c" colors={COLORS} speed={still ? 0 : 2} grain={0.25} height="290px">
        <div className="flex h-full flex-col items-center justify-center gap-7 px-3 text-center text-white">
          <h2 className="closing-title">Stop searching. <em>Start proving.</em></h2>
          <a href="#signup" className="btn light large">Create your practice</a>
        </div>
      </Velaris>
    </section>
  )
}
