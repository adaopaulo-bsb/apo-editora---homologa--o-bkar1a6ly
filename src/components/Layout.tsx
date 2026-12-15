/* Layout: cabeçalho (estante "Pop do Cerrado") e rodapé do site público da APO Editora */
import { useEffect, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import Orcamento from '@/components/Orcamento'

/* Cada item do menu é a lombada de um livro na estante. */
type Lombada = {
  rotulo: string
  href?: string
  orcamento?: boolean
  tamanho: string
  fundo: string
}

const lombadas: Lombada[] = [
  {
    rotulo: 'Como funciona',
    href: '/#como-funciona',
    tamanho: 'h-[138px] w-[42px] sm:h-[150px] sm:w-[60px]',
    fundo: 'radial-gradient(#141414 1.6px, transparent 2px) 0 0 / 9px 9px, #1E9BD7',
  },
  {
    rotulo: 'Equipe',
    href: '/#equipe',
    tamanho: 'h-[104px] w-[40px] sm:h-[124px] sm:w-[56px]',
    fundo: 'repeating-linear-gradient(45deg, #EC3D8A 0 6px, #F59CC4 6px 12px)',
  },
  {
    rotulo: 'Obras',
    href: '/#obras',
    tamanho: 'h-[128px] w-[44px] sm:h-[160px] sm:w-[62px]',
    fundo:
      'linear-gradient(#141414 0 4px, #1FA463 4px calc(100% - 14px), #141414 calc(100% - 14px) calc(100% - 10px), #1FA463 0)',
  },
  {
    rotulo: 'Contato',
    href: '/#raio-x',
    tamanho: 'h-[112px] w-[40px] sm:h-[134px] sm:w-[56px]',
    fundo: 'repeating-conic-gradient(#E2491F 0 25%, #F28A66 0 50%) 0 0 / 12px 12px',
  },
  {
    rotulo: 'Minha área',
    href: '/minha-area',
    tamanho: 'h-[120px] w-[42px] sm:h-[146px] sm:w-[60px]',
    fundo: 'radial-gradient(#D9A441 1.8px, transparent 2.2px) 0 0 / 10px 10px, #1F3A2E',
  },
  {
    rotulo: 'Orçamento',
    orcamento: true,
    tamanho: 'h-[116px] w-[42px] sm:h-[140px] sm:w-[58px]',
    fundo: 'repeating-linear-gradient(90deg, #FFC727 0 5px, #FFE08A 5px 10px)',
  },
]

const classeLombada =
  'lombada lombada-onda flex items-center justify-center rounded-t-[4px] border-[3px] border-b-0 border-[#141414] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1E9BD7]'

const classeRotulo =
  'rotate-180 whitespace-nowrap rounded-[2px] border-2 border-[#141414] bg-[#FFF6E5] px-[2px] py-[7px] text-[15px] font-extrabold leading-none text-[#141414] [font-stretch:75%] [writing-mode:vertical-rl] sm:text-[17px]'

/* Botão flutuante que aparece ao rolar a página e leva de volta à estante (menu) */
function VoltarAoMenu() {
  const [visivel, setVisivel] = useState(false)
  useEffect(() => {
    const aoRolar = () => setVisivel(window.scrollY > 500)
    aoRolar()
    window.addEventListener('scroll', aoRolar, { passive: true })
    return () => window.removeEventListener('scroll', aoRolar)
  }, [])
  if (!visivel) return null
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="botao-pop fixed bottom-5 right-4 z-40 flex min-h-[52px] items-center gap-2 rounded-[6px_22px_6px_22px] border-[3px] border-[#FFF6E5] bg-[#141414] px-4 font-pop text-base font-extrabold text-[#FFC727] shadow-[4px_4px_0_#EC3D8A] sm:bottom-8 sm:right-8"
    >
      <svg width="18" height="22" viewBox="0 0 18 26" aria-hidden="true">
        <path
          d="M9 25 V3 M2 10 L9 3 L16 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Menu
    </button>
  )
}

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header id="topo" className="bg-[#FFF6E5] font-pop text-[#141414]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 pt-4 sm:px-6 sm:pt-5">
          <Link
            to="/"
            className="flex items-center gap-3 sm:pb-8"
            aria-label="APO Editora, página inicial"
          >
            <img src="/logo/apo-pop.png" alt="" className="h-11 w-auto sm:h-16" />
            <span className="-rotate-[4deg] rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#EC3D8A] px-2.5 py-0.5 text-lg font-extrabold shadow-[3px_3px_0_#141414] sm:text-2xl">
              Editora
            </span>
          </Link>
          <nav aria-label="Principal" className="w-full sm:w-auto">
            <div className="flex items-end justify-center gap-[5px] px-1 sm:gap-[7px] sm:px-0">
              {lombadas.map((l, i) => {
                const estilo = { background: l.fundo, animationDelay: `${i * 0.18}s` }
                const rotulo = <span className={classeRotulo}>{l.rotulo}</span>
                return l.orcamento ? (
                  <Orcamento key={l.rotulo}>
                    <button
                      type="button"
                      className={`${classeLombada} ${l.tamanho}`}
                      style={estilo}
                    >
                      {rotulo}
                    </button>
                  </Orcamento>
                ) : (
                  <a
                    key={l.rotulo}
                    href={l.href}
                    className={`${classeLombada} ${l.tamanho}`}
                    style={estilo}
                  >
                    {rotulo}
                  </a>
                )
              })}
              <div className="ml-1 origin-bottom-left rotate-[8deg] sm:rotate-[9deg]">
                <a
                  href="/raio-x"
                  className={`${classeLombada} h-[160px] w-[54px] bg-[#141414] sm:h-[182px] sm:w-[74px]`}
                  style={{ animationDelay: `${lombadas.length * 0.18}s` }}
                >
                  <span className="rotulo-pulsa rotate-180 whitespace-nowrap rounded-[2px] border-2 border-[#FFF6E5] bg-[#FFC727] px-[3px] py-2 text-base font-extrabold leading-none text-[#141414] [font-stretch:75%] [writing-mode:vertical-rl] sm:text-[19px]">
                    Raio-X gratuito
                  </span>
                </a>
              </div>
            </div>
            <div className="relative z-[1] h-3 rounded-[3px] bg-[#141414] sm:h-3.5" />
            <div aria-hidden="true" className="flex justify-between px-7 sm:px-10">
              <span className="h-3.5 w-3.5 bg-[#141414] [clip-path:polygon(0_0,100%_0,0_100%)] sm:h-[18px] sm:w-[18px]" />
              <span className="h-3.5 w-3.5 bg-[#141414] [clip-path:polygon(0_0,100%_0,100%_100%)] sm:h-[18px] sm:w-[18px]" />
            </div>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t-4 border-[#141414] bg-[#141414] font-pop text-[#FFF6E5]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <img
              src="/logo/apo-completo-claro.png"
              alt="APO Comunicação & Estratégia"
              className="h-16 w-auto"
            />
            <span className="-rotate-[4deg] rounded-[4px_16px_4px_16px] border-[3px] border-[#FFF6E5] bg-[#EC3D8A] px-2.5 py-0.5 text-lg font-extrabold text-[#141414]">
              Editora
            </span>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[#FFF6E5]">
            Uma iniciativa da APO Comunicação &amp; Estratégia. Cada obra é conduzida por um editor,
            com apoio de inteligência artificial em etapas do trabalho.
          </p>
        </div>
      </footer>
      <VoltarAoMenu />
    </div>
  )
}
