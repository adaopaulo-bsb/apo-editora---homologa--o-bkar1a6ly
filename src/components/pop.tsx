/* Peças reutilizáveis do visual "Pop do Cerrado" (contorno preto grosso, cores chapadas, padrões) */
import type { CSSProperties, ReactNode } from 'react'

export const TINTA = '#141414'
export const PAPEL = '#FFF6E5'
export const CORES = {
  amarelo: '#FFC727',
  rosa: '#EC3D8A',
  ceu: '#1E9BD7',
  terra: '#E2491F',
  buriti: '#1FA463',
  cerrado: '#1F3A2E',
}

/* Padrões de fundo (bolinhas, listras, xadrez) */
export const PADROES = {
  bolinhasAmarelo: `radial-gradient(${TINTA} 1.6px, transparent 2px) 0 0 / 14px 14px, ${CORES.amarelo}`,
  bolinhasCeu: `radial-gradient(${TINTA} 1.6px, transparent 2px) 0 0 / 8px 8px, ${CORES.ceu}`,
  listrasAmarelo: `repeating-linear-gradient(45deg, ${CORES.amarelo} 0 5px, #FFE08A 5px 10px)`,
  xadrezRosa: `repeating-conic-gradient(${CORES.rosa} 0 25%, #F59CC4 0 50%) 0 0 / 12px 12px`,
  listrasBuriti: `repeating-linear-gradient(90deg, ${CORES.buriti} 0 5px, #7DD3A5 5px 10px)`,
  bolinhasCerrado: `radial-gradient(rgba(217, 164, 65, 0.35) 1.5px, transparent 2px) 0 0 / 16px 16px, ${CORES.cerrado}`,
  listrasCeu: `repeating-linear-gradient(-45deg, ${CORES.ceu} 0 14px, #43B0E3 14px 28px)`,
}

/* Seta dos botões: a mesma em todos */
export const Seta = () => (
  <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true" className="flex-none">
    <path
      d="M1 9 H23 M16 2 L23 9 L16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

/* Botão-livro (ação principal): face chapada e borda de páginas listrada à direita */
export const classeBotaoLivro = (tinta = false) =>
  `botao-pop flex min-h-[64px] items-stretch overflow-hidden rounded-[6px_30px_6px_30px] border-[3px] border-[#141414] font-pop text-lg font-extrabold ${
    tinta
      ? 'bg-[#141414] text-[#FFC727] shadow-[6px_6px_0_#FFC727]'
      : 'bg-[#FFC727] text-[#141414] shadow-[6px_6px_0_#141414]'
  }`

export const MioloBotaoLivro = ({
  children,
  tinta = false,
}: {
  children: ReactNode
  tinta?: boolean
}) => (
  <>
    <span className="flex flex-1 items-center justify-between gap-3 pl-5 pr-4 text-left">
      {children}
      <Seta />
    </span>
    <span
      aria-hidden="true"
      className={`w-[26px] flex-none border-l-[3px] bg-[repeating-linear-gradient(#FFF6E5_0_3px,#141414_3px_4px)] ${
        tinta ? 'border-[#FFC727]' : 'border-[#141414]'
      }`}
    />
  </>
)

/* Botão-folha (ação secundária): papel, cantos invertidos e sombra colorida */
export const classeBotaoFolha = (sombra = '#EC3D8A') =>
  `botao-pop flex min-h-[58px] items-center justify-between gap-3 rounded-[30px_6px_30px_6px] border-[3px] border-[#141414] bg-[#FFF6E5] px-5 text-left font-pop text-lg font-bold text-[#141414] ${
    sombra === '#1E9BD7'
      ? 'shadow-[6px_6px_0_#1E9BD7]'
      : sombra === '#FFC727'
        ? 'shadow-[6px_6px_0_#FFC727]'
        : 'shadow-[6px_6px_0_#EC3D8A]'
  }`

/* Fita-marcador: rótulo de seção em tira preta com corte em V */
export const Fita = ({ children, clara = false }: { children: ReactNode; clara?: boolean }) => (
  <p
    className={`m-0 inline-block self-start py-2 pl-3 pr-7 font-pop text-[11px] font-bold uppercase tracking-[1px] [clip-path:polygon(0_0,100%_0,calc(100%_-_14px)_50%,100%_100%,0_100%)] sm:text-xs ${
      clara ? 'bg-[#FFF6E5] text-[#141414]' : 'bg-[#141414] text-[#FFF6E5]'
    }`}
  >
    {children}
  </p>
)

/* Destaque: palavra dentro de um bloco de cor, inclinado, com contorno e sombra */
export const Destaque = ({
  children,
  cor = CORES.amarelo,
  giro = 2,
}: {
  children: ReactNode
  cor?: string
  giro?: number
}) => (
  <span
    className="inline-block border-[3px] border-[#141414] px-2 text-[#141414] shadow-[4px_4px_0_#141414] sm:border-4 sm:px-3"
    style={{ background: cor, transform: `rotate(${giro}deg)` }}
  >
    {children}
  </span>
)

/* Marcador: etiqueta com corte à esquerda (gêneros, áreas) */
export const Marcador = ({ children, cor = PAPEL }: { children: ReactNode; cor?: string }) => (
  <span
    className="inline-block py-1.5 pl-[18px] pr-3 font-pop text-[13px] font-bold text-[#141414] [clip-path:polygon(10px_0,100%_0,100%_100%,10px_100%,0_50%)]"
    style={{ background: cor }}
  >
    {children}
  </span>
)

/* Livro aberto que voa batendo as páginas como asas */
export const LivroVoando = ({
  esquerda = CORES.ceu,
  direita = CORES.amarelo,
  className = '',
  style,
}: {
  esquerda?: string
  direita?: string
  className?: string
  style?: CSSProperties
}) => (
  <svg
    viewBox="0 0 74 48"
    aria-hidden="true"
    className={`flutua pointer-events-none ${className}`}
    style={style}
  >
    <g className="asa-e">
      <path
        d="M37 10 C26 2 12 2 3 6 L3 40 C12 36 26 36 37 44 Z"
        fill={esquerda}
        stroke={TINTA}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </g>
    <g className="asa-d">
      <path
        d="M37 10 C48 2 62 2 71 6 L71 40 C62 36 48 36 37 44 Z"
        fill={direita}
        stroke={TINTA}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </g>
  </svg>
)

/* Número da etapa dentro de um círculo estampado */
export const NumeroEstampado = ({ n, fundo }: { n: number; fundo: string }) => (
  <span
    aria-hidden="true"
    className="flex h-[60px] w-[60px] flex-none items-center justify-center rounded-full border-[3px] border-[#141414]"
    style={{ background: fundo }}
  >
    <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full border-2 border-[#141414] bg-[#FFF6E5] font-pop text-[17px] font-extrabold text-[#141414]">
      {String(n).padStart(2, '0')}
    </span>
  </span>
)

/* Sol de pontas (fundo dos retratos) */
export const SOL =
  'polygon(50% 0%, 58.7% 12%, 71.7% 5%, 74.3% 19.5%, 89.1% 18.8%, 85.1% 33.1%, 98.7% 38.9%, 89% 50%, 98.7% 61.1%, 85.1% 66.9%, 89.1% 81.2%, 74.3% 80.5%, 71.7% 95%, 58.7% 88%, 50% 100%, 41.3% 88%, 28.3% 95%, 25.7% 80.5%, 10.9% 81.2%, 14.9% 66.9%, 1.3% 61.1%, 11% 50%, 1.3% 38.9%, 14.9% 33.1%, 10.9% 18.8%, 25.7% 19.5%, 28.3% 5%, 41.3% 12%)'

/* Faixa da rotativa: dois rolos girando e uma fita de papel impressa passando */
export const Rotativa = ({ itens }: { itens: string[] }) => {
  const texto = `${itens.map((i) => i.toUpperCase()).join(' ● ')} ●`
  return (
    <section
      aria-label="Gêneros que editamos"
      className="relative h-[140px] overflow-hidden bg-[#141414]"
    >
      <p className="sr-only">Gêneros que editamos: {itens.join(', ')}.</p>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-[47px] flex h-[46px] items-center overflow-hidden border-y-[3px] border-[#FFC727] bg-[#FFF6E5]"
      >
        <div className="corre flex w-max whitespace-nowrap font-pop text-[19px] font-extrabold tracking-[1px] text-[#141414] sm:text-[21px]">
          <span className="pr-6">
            {texto} {texto}
          </span>
          <span className="pr-6">
            {texto} {texto}
          </span>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="gira absolute -left-[38px] top-[18px] flex h-[104px] w-[104px] items-center justify-center rounded-full border-4 border-[#FFF6E5] sm:left-[60px]"
        style={{
          background: `repeating-conic-gradient(${CORES.amarelo} 0 26deg, ${TINTA} 26deg 32deg)`,
        }}
      >
        <span className="h-[30px] w-[30px] rounded-full border-4 border-[#141414] bg-[#EC3D8A]" />
      </div>
      <div
        aria-hidden="true"
        className="gira absolute -right-[38px] top-[18px] flex h-[104px] w-[104px] items-center justify-center rounded-full border-4 border-[#FFF6E5] [animation-direction:reverse] sm:right-[60px]"
        style={{
          background: `repeating-conic-gradient(${CORES.rosa} 0 26deg, ${TINTA} 26deg 32deg)`,
        }}
      >
        <span className="h-[30px] w-[30px] rounded-full border-4 border-[#141414] bg-[#1E9BD7]" />
      </div>
    </section>
  )
}

/* Estante de gêneros: livros deitados numa pilha sobre a prateleira, conversando com o menu-estante */
const livrosDeitados = [
  {
    fundo: PADROES.xadrezRosa,
    largura: 'w-[210px] sm:w-[260px]',
    desvio: 'translate-x-[18px] -rotate-[2deg]',
  },
  {
    fundo: PADROES.bolinhasCeu,
    largura: 'w-[240px] sm:w-[300px]',
    desvio: '-translate-x-[10px] rotate-[1.5deg]',
  },
  {
    fundo: PADROES.listrasAmarelo,
    largura: 'w-[230px] sm:w-[290px]',
    desvio: 'translate-x-[8px] -rotate-1',
  },
  {
    fundo: PADROES.listrasBuriti,
    largura: 'w-[260px] sm:w-[330px]',
    desvio: '-translate-x-[6px] rotate-[0.8deg]',
  },
  {
    fundo: `radial-gradient(#D9A441 1.8px, transparent 2.2px) 0 0 / 10px 10px, ${CORES.cerrado}`,
    largura: 'w-[290px] sm:w-[360px]',
    desvio: '',
  },
]

export const EstanteGeneros = ({
  itens,
  aoEscolher,
}: {
  itens: string[]
  aoEscolher: (genero: string) => void
}) => (
  <section aria-labelledby="generos-titulo" className="mx-auto max-w-6xl px-4 pb-4 pt-6 sm:px-6">
    <div className="flex flex-col items-center gap-4 text-center">
      <p
        id="generos-titulo"
        className="font-pop text-[22px] font-extrabold leading-tight text-[#141414] [font-stretch:85%] sm:text-[26px]"
      >
        Gêneros que editamos
      </p>
      <p className="-mt-2 text-sm text-muted-foreground">
        Toque num livro para ver as obras daquele gênero.
      </p>
      <ul className="flex flex-col items-center">
        {itens.map((g, i) => {
          const l = livrosDeitados[i % livrosDeitados.length]
          return (
            <li key={g} className={`${i > 0 ? '-mt-[3px]' : ''}`}>
              <button
                type="button"
                onClick={() => aoEscolher(g)}
                aria-label={`Ver obras de ${g}`}
                className={`lombada flex h-[46px] items-center justify-center rounded-[4px] border-[3px] border-[#141414] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1E9BD7] sm:h-[52px] ${l.largura} ${l.desvio}`}
                style={{ background: l.fundo }}
              >
                <span className="border-2 border-[#141414] bg-[#FFF6E5] px-3 py-1 font-pop text-[17px] font-extrabold leading-none text-[#141414] sm:text-lg">
                  {g}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div aria-hidden="true" className="w-full max-w-[420px]">
        <div className="h-3 rounded-[3px] bg-[#141414]" />
        <div className="flex justify-between px-8">
          <span className="h-3.5 w-3.5 bg-[#141414] [clip-path:polygon(0_0,100%_0,0_100%)]" />
          <span className="h-3.5 w-3.5 bg-[#141414] [clip-path:polygon(0_0,100%_0,100%_100%)]" />
        </div>
      </div>
    </div>
  </section>
)
