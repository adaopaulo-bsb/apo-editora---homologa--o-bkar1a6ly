/* Leitura da nota ("Exige edição profunda") com explicação ao toque ou ao clique */
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { explicacaoDaNota, leituraDaNota } from '@/lib/editorial'

export default function LeituraNota({ nota }: { nota: number | string | undefined }) {
  const leitura = leituraDaNota(nota)
  if (!leitura) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="basis-full text-left text-sm font-semibold underline decoration-[#141414] decoration-dotted decoration-2 underline-offset-4"
          aria-label={`${leitura}. O que isso significa?`}
        >
          {leitura} <span aria-hidden="true">(?)</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(92vw,360px)] border-[3px] border-[#141414] bg-[#FFF6E5] p-4 text-[15px] leading-relaxed text-[#141414] shadow-[4px_4px_0_#141414]"
      >
        <p className="font-extrabold">{leitura}</p>
        <p className="mt-1 font-normal">{explicacaoDaNota(nota)}</p>
      </PopoverContent>
    </Popover>
  )
}
