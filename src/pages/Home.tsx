/* Home pública da APO Editora: visual "Pop do Cerrado" */
import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import Orcamento from '@/components/Orcamento'
import FalarComEditor from '@/components/FalarComEditor'
import {
  CORES,
  Destaque,
  Fita,
  LivroVoando,
  Marcador,
  MioloBotaoLivro,
  NumeroEstampado,
  PADROES,
  PAPEL,
  EstanteGeneros,
  Seta,
  classeBotaoFolha,
  classeBotaoLivro,
} from '@/components/pop'

const etapas = [
  [
    'Raio-X da obra',
    'Diagnóstico prévio com nota de prontidão, pontos fortes, ajustes e um exemplo de antes e depois.',
    'Gratuito',
  ],
  [
    'Parecer editorial',
    'Um editor lê a obra inteira e entrega um relatório com o que ela precisa e o preço fechado dos próximos serviços.',
    '',
  ],
  [
    'Texto e projeto gráfico',
    'Preparação do texto, diagramação e capa, cada etapa com preço e prazo informados antes de você contratar.',
    '',
  ],
  [
    'Publicação e lançamento',
    'ISBN, livro impresso e e-book, e posicionamento da obra junto aos leitores.',
    '',
  ],
]

type Filtro = 'todas' | 'contos' | 'poesia' | 'juridico'

const filtros: [Filtro, string][] = [
  ['todas', 'Todas'],
  ['contos', 'Contos e crônicas'],
  ['poesia', 'Poesia'],
  ['juridico', 'Jurídico'],
]

const obras: {
  capa: string
  alt: string
  titulo: string
  ano: string
  tags: Filtro[]
  desc: string
  creditos: [string, string][]
}[] = [
  {
    capa: '/capas/fc2.jpg',
    alt: 'Capa de Fígado e Coração, 2ª edição',
    titulo: 'Fígado e Coração: Amor & Superação',
    ano: '2ª edição · 2026',
    tags: ['contos'],
    desc: 'Crônicas reais de amor, coragem e superação, a partir de uma doação de fígado de mãe para filha. Primeiro livro de Tati Rocha, em edição ampliada.',
    creditos: [
      ['Gênero', 'Crônicas e relato'],
      ['Papel', 'Edição: Adão Paulo Oliveira'],
      ['Formato', '206 páginas'],
      ['Ilustração da capa', 'Karla Gonçalves'],
    ],
  },
  {
    capa: '/capas/fc1.jpg',
    alt: 'Capa de Fígado e Coração, 1ª edição',
    titulo: 'Fígado e Coração: Amor & Superação',
    ano: '1ª edição',
    tags: ['contos'],
    desc: 'A primeira edição do livro de Tati Rocha, com prefácio da Dra. Elisa de Carvalho.',
    creditos: [
      ['Gênero', 'Crônicas e relato'],
      ['Papel', 'Edição: Adão Paulo Oliveira'],
      ['Ilustração da capa', 'Markito'],
    ],
  },
  {
    capa: '/capas/cartas.jpg',
    alt: 'Capa de Cartas de Adão',
    titulo: 'Cartas de Adão: Poemas & Contos',
    ano: '1ª edição · 2005',
    tags: ['poesia', 'contos'],
    desc: 'Livro de poemas e contos de Adão Paulo Oliveira, publicado pela Câmara Brasileira de Jovens Escritores.',
    creditos: [
      ['Gênero', 'Poesia e contos'],
      ['Papel', 'Autor'],
      ['Formato', '110 páginas'],
    ],
  },
  {
    capa: '/capas/dv.jpg',
    alt: 'Capa de O Direito à Vida',
    titulo: 'O Direito à Vida: Ensaios sobre a Doação de Órgãos',
    ano: '2026',
    tags: ['juridico'],
    desc: 'Coletânea de ensaios da Comissão de Direito Médico e da Saúde da OAB Subseção Águas Claras/DF, em quatro partes, da Lei nº 9.434/1997 ao acesso à Justiça.',
    creditos: [
      ['Gênero', 'Jurídico'],
      ['Realização', 'OAB Águas Claras/DF'],
      ['Assessoria editorial', 'APO Comunicação & Estratégia'],
      ['Editores', 'Adão Paulo Oliveira e Tati Rocha'],
      ['Coordenação editorial', 'Tati Rocha'],
      ['Formato', '182 páginas'],
    ],
  },
  {
    capa: '/capas/stf.jpg',
    alt: 'Capa do Balanço da Presidência do Supremo Tribunal Federal, gestão 2018-2020',
    titulo: 'Balanço da Presidência do Supremo Tribunal Federal',
    ano: 'Gestão 2018 a 2020',
    tags: ['juridico'],
    desc: 'Balanço da gestão da Presidência do STF, sob o lema Eficiência, Transparência, Responsabilidade.',
    creditos: [
      ['Publicação', 'Supremo Tribunal Federal'],
      ['Impressão', 'Secretaria de Documentação STF'],
      ['Papel', 'Supervisão e edição: Adão Paulo Oliveira'],
      ['Formato', '170 páginas'],
    ],
  },
  {
    capa: '/capas/anuario.jpg',
    alt: 'Capa do Anuário da Advocacia Pública do Brasil',
    titulo: 'Anuário da Advocacia Pública do Brasil',
    ano: '2014',
    tags: ['juridico'],
    desc: 'Edição especial sobre a atuação da advocacia pública no país: do pré-sal à Copa, os defensores do patrimônio e das políticas sociais.',
    creditos: [
      ['Gênero', 'Jurídico'],
      ['Publicação', 'Consultor Jurídico'],
      ['Papel', 'Chefe da Assessoria de Comunicação: Adão Paulo Oliveira'],
    ],
  },
]

const trajetoriaAdao = {
  rotulo: 'Trajetória de Adão Paulo Oliveira',
  titulo: 'Experiência em jornalismo e comunicação jurídica',
  texto:
    'Mais de 30 anos entre redações de televisão, assessorias de comunicação e publicações institucionais de órgãos do sistema de Justiça. Essa vivência com texto, edição e apuração orienta a linha editorial da APO.',
  itens: [
    [
      '1999 a 2001',
      'Repórter e editor de Política e Economia',
      'TV Bandeirantes, Brasília',
      'Cobertura diária de política nacional e economia, com o Palácio do Planalto, o Congresso e os ministérios econômicos, para os jornais da rede.',
    ],
    [
      '2003 a 2004',
      'Repórter, editor e apresentador',
      'TV Câmara',
      'Cobertura especializada do Poder Legislativo, de plenários, comissões e CPIs, com edição e apresentação de telejornais ao vivo.',
    ],
    [
      '2007 a 2016',
      'Chefe da Assessoria de Comunicação',
      'Advocacia-Geral da União (AGU)',
      'Implantou a estrutura de comunicação institucional da AGU: portal de notícias, assessoria de imprensa, redes sociais e programas próprios de rádio e televisão, entre eles a Revista da AGU.',
    ],
    [
      '2018 a 2021',
      'Chefe da Assessoria de Comunicação da Presidência',
      'Supremo Tribunal Federal (STF)',
      'Estruturou os processos de comunicação da Presidência da Corte, com textos e campanhas sobre temas de grande relevância constitucional.',
    ],
    [
      '2021 a 2022',
      'Secretário de Comunicação Social',
      'Conselho Nacional do Ministério Público (CNMP)',
      'Conduziu a comunicação do Conselho, com foco em transparência e no diálogo com a sociedade e com os operadores do Direito.',
    ],
  ],
}

const trajetoriaTati = {
  rotulo: 'Trajetória de Tati Rocha',
  titulo: 'Professora de texto, autora e editora-associada',
  texto:
    'Quase uma década em sala de aula ensinando a ler e a escrever, e hoje autora publicada. Esse olhar de professora orienta a leitura e a coordenação editorial de contos e crônicas na APO.',
  itens: [
    [
      '1997 a 2005',
      'Professora de Língua Portuguesa, Texto e Redação',
      'Rede pública e escolas particulares de Brasília',
      'Docência em língua portuguesa e produção textual na Fundação Educacional do DF, na Secretaria de Educação, no INEI, no Centro Educacional Leonardo da Vinci (1998 a 2003) e na Sociedade Educacional Fênix (2004 a 2005).',
    ],
    [
      'Desde 2025',
      'Escritora e autora',
      'Fígado e Coração',
      'Autora de "Fígado e Coração: Amor e Superação", com edição de Adão Paulo Oliveira e participação em lançamentos e ações de conscientização sobre doação e transplante de órgãos.',
    ],
    [
      'Competências',
      'Texto, didática e palestras',
      '',
      'Produção, revisão e edição de textos, comunicação oral e didática, escuta ativa e gestão de prazos, que se traduzem em orientação cuidadosa ao autor.',
    ],
  ],
}

/* Fundo do palco das capas: tons suaves e pontilhado discreto, para as capas serem o destaque */
const FUNDO_PALCO = `radial-gradient(rgba(20, 20, 20, 0.14) 1.6px, transparent 2px) 0 0 / 14px 14px, #EBD59A`

/* Capas que flutuam no palco da abertura (composição de 560 × 500, reduzida no celular) */
const palco = [
  {
    capa: '/capas/anuario.jpg',
    alt: 'Capa do Anuário da Advocacia Pública',
    pos: 'left-[30px] top-[96px] h-[200px]',
    r: '-8deg',
    atraso: '0s',
  },
  {
    capa: '/capas/dv.jpg',
    alt: 'Capa de O Direito à Vida',
    pos: 'left-[200px] top-[40px] h-[210px]',
    r: '3deg',
    atraso: '-1.7s',
  },
  {
    capa: '/capas/fc1.jpg',
    alt: 'Capa de Fígado e Coração, 1ª edição',
    pos: 'left-[380px] top-[60px] h-[210px]',
    r: '7deg',
    atraso: '-3.1s',
  },
  {
    capa: '/capas/cartas.jpg',
    alt: 'Capa de Cartas de Adão',
    pos: 'left-[220px] top-[228px] h-[130px]',
    r: '-6deg',
    atraso: '-4s',
  },
  {
    capa: '/capas/stf.jpg',
    alt: 'Capa do Balanço da Presidência do Supremo Tribunal Federal',
    pos: 'left-[110px] top-[280px] h-[180px]',
    r: '-4deg',
    atraso: '-0.9s',
  },
  {
    capa: '/capas/fc2.jpg',
    alt: 'Capa de Fígado e Coração, 2ª edição',
    pos: 'left-[330px] top-[262px] h-[214px]',
    r: '5deg',
    atraso: '-2.4s',
  },
]

/* Cada etapa é uma folha que sai da rotativa, com estampa, canto e sombra próprios */
const estiloEtapa = [
  {
    fundo: PADROES.listrasAmarelo,
    cls: 'rounded-[4px_4px_36px_4px] shadow-[6px_6px_0_#1E9BD7] -rotate-[1.2deg]',
  },
  {
    fundo: PADROES.bolinhasCeu,
    cls: 'rounded-[4px_4px_4px_36px] shadow-[-6px_6px_0_#EC3D8A] rotate-1',
  },
  {
    fundo: PADROES.xadrezRosa,
    cls: 'rounded-[4px_4px_36px_4px] shadow-[6px_6px_0_#1FA463] -rotate-[0.8deg]',
  },
  {
    fundo: PADROES.listrasBuriti,
    cls: 'rounded-[4px_4px_4px_36px] shadow-[-6px_6px_0_#E2491F] rotate-[1.2deg]',
  },
]

const sombraObra = [
  'shadow-[6px_6px_0_#1E9BD7]',
  'shadow-[6px_6px_0_#EC3D8A]',
  'shadow-[6px_6px_0_#1FA463]',
  'shadow-[6px_6px_0_#FFC727]',
]

const giro = (r: string, atraso = '0s') => ({ '--r': r, animationDelay: atraso }) as CSSProperties

const CartaoEquipe = ({
  dados,
  retrato,
  nome,
  papel,
  corSol,
  sombra,
  children,
}: {
  dados: typeof trajetoriaAdao
  retrato: string
  nome: string
  papel: string
  corSol: string
  sombra: string
  children: ReactNode
}) => {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  return (
    <article
      className={`rounded-[4px_36px_4px_36px] border-[3px] border-[#141414] bg-[#FFF6E5] p-5 text-[#141414] sm:p-7 ${sombra}`}
    >
      <div className="flex items-center gap-4">
        <img
          src={retrato}
          alt={nome}
          className="h-[104px] w-[104px] flex-none rounded-full border-[3px] border-[#141414] object-cover"
          style={{ boxShadow: `4px 4px 0 ${corSol}` }}
        />
        <div className="min-w-0">
          <span
            className="inline-block border-2 border-[#141414] px-2.5 py-0.5 font-pop text-xs font-extrabold uppercase tracking-[1px]"
            style={{ background: corSol }}
          >
            {papel}
          </span>
          <h3 className="mt-2 font-pop text-[28px] font-extrabold leading-[1.05] text-[#141414] [font-stretch:85%]">
            {nome}
          </h3>
        </div>
      </div>
      {children}
      <div onPointerLeave={(e) => e.pointerType === 'mouse' && setAberto(false)}>
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={id}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setAberto(true)}
          onClick={() => setAberto((v) => !v)}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 font-pop text-base font-extrabold text-[#141414] underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
        >
          {aberto ? 'Ocultar trajetória' : 'Ver trajetória completa'}
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`transition-transform ${aberto ? 'rotate-180' : ''}`}
          >
            <path
              d="M2 5 L8 11 L14 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <div
          id={id}
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${
            aberto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="overflow-hidden">
            <div className="mt-4 border-t-[3px] border-[#141414] pt-4">
              <p className="font-pop text-xs font-bold uppercase tracking-[1px] text-terracota">
                {dados.rotulo}
              </p>
              <h4 className="mt-1 font-pop text-xl font-extrabold leading-tight">{dados.titulo}</h4>
              <p className="mt-2 text-base leading-snug text-muted-foreground">{dados.texto}</p>
              <div className="mt-3">
                {dados.itens.map(([quando, cargo, onde, texto]) => (
                  <div key={cargo} className="border-t-2 border-dashed border-[#141414]/30 py-3">
                    <p className="font-pop text-xs font-bold uppercase tracking-wider text-terracota">
                      {quando}
                    </p>
                    <p className="font-pop text-lg font-extrabold leading-tight">{cargo}</p>
                    {onde && <p className="text-xs text-muted-foreground">{onde}</p>}
                    <p className="mt-1 text-base leading-snug">{texto}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

const tituloSecao =
  'font-pop text-[40px] font-extrabold leading-[1.08] text-[#141414] [font-stretch:82%] sm:text-5xl'

export default function Home() {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const visiveis = obras.filter((o) => filtro === 'todas' || o.tags.includes(filtro))

  return (
    <div className="font-pop text-[#141414]">
      <section
        id="inicio"
        className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12 lg:pt-10"
      >
        <div className="relative flex min-w-0 flex-col gap-5">
          <LivroVoando
            esquerda={CORES.terra}
            direita={CORES.buriti}
            className="absolute -top-14 right-0 z-10 w-16 sm:-top-12 sm:w-20"
            style={giro('12deg', '-2s')}
          />
          <Fita>Talentos humanos e IA de última geração</Fita>
          <h1 className="font-pop text-[44px] font-extrabold leading-[1.14] tracking-[-0.5px] text-[#141414] [font-stretch:82%] sm:text-6xl lg:text-[66px]">
            Seu{' '}
            <Destaque cor={CORES.rosa} giro={-3}>
              livro
            </Destaque>{' '}
            merece uma edição à altura da <Destaque>sua história</Destaque>
          </h1>
          <p className="max-w-xl text-[17px] leading-relaxed text-muted-foreground sm:text-lg">
            A APO Comunicação e Estratégia trabalha com um time de profissionais com vasta
            experiência em editoração, e suporte de Inteligência Artificial.
          </p>
          <p className="max-w-xl rounded-[4px_26px_4px_26px] border-[3px] border-[#141414] bg-white px-[18px] py-4 text-base leading-relaxed shadow-[6px_6px_0_#1E9BD7] sm:text-[17px]">
            Responda a um questionário, envie seu manuscrito e receba, sem custo, o{' '}
            <strong>Raio-X da obra</strong>: um diagnóstico com pontos fortes, ajustes e o caminho
            até a publicação.
          </p>
          <div className="mt-2 flex flex-col gap-[18px] sm:flex-row sm:flex-wrap">
            <a href="/raio-x" className={classeBotaoLivro()}>
              <MioloBotaoLivro>Fazer o Raio-X gratuito</MioloBotaoLivro>
            </a>
            <a href="#equipe" className={classeBotaoFolha()}>
              Conhecer a equipe
              <Seta />
            </a>
          </div>
        </div>

        <div
          className="relative h-[310px] overflow-hidden rounded-[4px_40px_4px_40px] border-[3px] border-[#141414] sm:h-[470px] sm:rounded-[6px_60px_6px_60px] sm:border-4"
          style={{ background: FUNDO_PALCO }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#E2B7A5] [clip-path:polygon(0_64%,100%_28%,100%_100%,0_100%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#A9C0D0] [clip-path:polygon(60%_100%,100%_56%,100%_100%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#B5C7A8] [clip-path:polygon(0_0,22%_0,0_30%)]"
          />
          <div className="absolute left-1/2 top-0 h-[500px] w-[560px] origin-top -translate-x-1/2 scale-[0.62] sm:scale-[0.94]">
            <LivroVoando
              esquerda={CORES.terra}
              direita={PAPEL}
              className="absolute left-[30px] top-[24px] w-20"
              style={giro('-12deg', '-1.2s')}
            />
            {palco.map((c) => (
              <img
                key={c.capa}
                src={c.capa}
                alt={c.alt}
                className={`flutua absolute w-auto border-[3px] border-[#141414] shadow-[6px_6px_0_#141414] ${c.pos}`}
                style={giro(c.r, c.atraso)}
              />
            ))}
          </div>
        </div>
      </section>

      <EstanteGeneros
        itens={['Contos', 'Poesia', 'Jurídico', 'Jornalismo', 'Crônicas']}
        aoEscolher={(g) => {
          const mapa: Record<string, Filtro> = {
            Contos: 'contos',
            Crônicas: 'contos',
            Poesia: 'poesia',
            Jurídico: 'juridico',
          }
          setFiltro(mapa[g] ?? 'todas')
          document.getElementById('obras')?.scrollIntoView({ behavior: 'smooth' })
        }}
      />

      <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col gap-4">
          <Fita>Do manuscrito ao livro</Fita>
          <h2 className={tituloSecao}>
            Como{' '}
            <Destaque cor={CORES.ceu} giro={-2}>
              funciona
            </Destaque>
          </h2>
          <p className="max-w-2xl text-[17px] leading-relaxed text-muted-foreground sm:text-lg">
            Você começa de graça e só contrata o que a sua obra realmente precisa.
          </p>
        </div>
        <div
          aria-hidden="true"
          className="mt-8 h-[38px] overflow-hidden rounded-[19px] border-[3px] border-[#141414] bg-[#FFC727]"
        >
          <div className="corre-rapido h-full w-[200%] bg-[repeating-linear-gradient(90deg,#141414_0_4px,transparent_4px_24px)]" />
        </div>
        <ol className="mt-7 grid gap-7 px-1.5 md:grid-cols-2 md:gap-9">
          {etapas.map(([nome, texto, tag], i) => (
            <li
              key={nome}
              className={`relative flex gap-3.5 border-[3px] border-[#141414] bg-white px-4 pb-5 pt-[22px] ${estiloEtapa[i].cls}`}
            >
              {tag && (
                <span className="absolute -top-[15px] right-4 rotate-[4deg] rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-[#EC3D8A] px-3 py-0.5 text-[13px] font-extrabold">
                  {tag}
                </span>
              )}
              <NumeroEstampado n={i + 1} fundo={estiloEtapa[i].fundo} />
              <div className="min-w-0">
                <h3 className="font-pop text-[22px] font-extrabold leading-[1.15] text-[#141414] [font-stretch:88%]">
                  {nome}
                </h3>
                <p className="mt-1.5 text-[15px] leading-[1.45] text-muted-foreground sm:text-base">
                  {texto}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex">
          <Orcamento>
            <button type="button" className={`${classeBotaoFolha('#1E9BD7')} w-full sm:w-auto`}>
              Orçamento: veja preços e prazos
              <Seta />
            </button>
          </Orcamento>
        </div>
      </section>

      <section
        id="equipe"
        className="py-16 text-[#FFF6E5]"
        style={{ background: PADROES.bolinhasCerrado }}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-4">
            <Fita clara>Quem edita o seu livro</Fita>
            <h2 className={`${tituloSecao} text-[#FFF6E5]`}>
              Equipe <Destaque>editorial</Destaque>
            </h2>
            <p className="max-w-2xl text-[17px] leading-relaxed text-[#FFF6E5] sm:text-lg">
              Experiência em editoração, texto jurídico, jornalismo e literatura, com uma rede de
              revisores, diagramadores e ilustradores parceiros.
            </p>
          </div>
          <div className="mt-10 grid items-start gap-10 md:grid-cols-2">
            <CartaoEquipe
              dados={trajetoriaAdao}
              retrato="/equipe/adao.jpg"
              nome="Adão Paulo Oliveira"
              papel="Editor"
              corSol={CORES.amarelo}
              sombra="shadow-[8px_8px_0_#FFC727]"
            >
              <p className="mt-4 text-[17px] leading-snug">
                Jornalista e psicólogo, com mais de 30 anos de atuação em comunicação institucional.
                Conduz a linha editorial, a revisão e o relacionamento com os autores.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {['Ficção (contos)', 'Poesia', 'Jurídico', 'Jornalismo'].map((c) => (
                  <Marcador key={c} cor="#FFE08A">
                    {c}
                  </Marcador>
                ))}
              </div>
              <ul className="mt-4 list-disc space-y-1.5 pl-5 text-base leading-snug text-muted-foreground">
                <li>
                  Editor de <i>Fígado e Coração: Amor &amp; Superação</i>, de Tati Rocha (1ª e 2ª
                  edições)
                </li>
                <li>
                  Autor de <i>Cartas de Adão: Poemas &amp; Contos</i> (2005)
                </li>
                <li>
                  Editor, com Tati Rocha, de{' '}
                  <i>O Direito à Vida: Ensaios sobre a Doação de Órgãos</i> (OAB Águas Claras/DF,
                  2026), com assessoria editorial da APO
                </li>
                <li>
                  Chefe da Assessoria de Comunicação, com participação no{' '}
                  <i>Anuário da Advocacia Pública do Brasil</i> (Consultor Jurídico, 2014)
                </li>
              </ul>
            </CartaoEquipe>
            <CartaoEquipe
              dados={trajetoriaTati}
              retrato="/equipe/tati.jpg"
              nome="Tati Rocha"
              papel="Editora-associada"
              corSol={CORES.rosa}
              sombra="shadow-[8px_8px_0_#EC3D8A]"
            >
              <p className="mt-4 text-[17px] leading-snug">
                De Brasília, formada em Letras, professora e terapeuta integrativa. Escritora e
                palestrante, autora de <i>Fígado e Coração</i>, seu primeiro livro. Apoia a equipe
                editorial e acolhe autores estreantes.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {['Crônicas e relatos', 'Autores estreantes', 'Apoio editorial'].map((c) => (
                  <Marcador key={c} cor="#F9C6DD">
                    {c}
                  </Marcador>
                ))}
              </div>
              <ul className="mt-4 list-disc space-y-1.5 pl-5 text-base leading-snug text-muted-foreground">
                <li>
                  Editora e coordenadora editorial de <i>O Direito à Vida</i> (OAB Águas Claras/DF,
                  2026)
                </li>
                <li>
                  Vive o processo editorial dos dois lados: como autora e como parte da equipe
                </li>
                <li>
                  <i>Fígado e Coração</i> nasceu de uma história real de doação de órgãos e
                  superação
                </li>
              </ul>
            </CartaoEquipe>
          </div>
          <p className="mt-10 max-w-3xl text-base font-semibold leading-relaxed text-[#FFF6E5]">
            Cada obra é conduzida por um editor da APO, com a colaboração de Inteligência Artificial
            em etapas do trabalho.
          </p>
        </div>
      </section>

      <section id="obras" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-col gap-4">
          <Fita>Experiência editorial</Fita>
          <h2 className={tituloSecao}>
            Obras e áreas de{' '}
            <Destaque cor={CORES.rosa} giro={-2}>
              atuação
            </Destaque>
          </h2>
          <p className="text-[17px] text-muted-foreground sm:text-lg">
            Alguns trabalhos que mostram a nossa experiência com diferentes tipos de texto.
          </p>
        </div>
        <div
          className="mb-10 mt-7 flex flex-wrap gap-3"
          role="group"
          aria-label="Filtrar obras por área"
        >
          {filtros.map(([id, nome]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
              className={`min-h-[44px] rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] px-4 text-sm font-bold ${
                filtro === id
                  ? 'bg-[#141414] text-[#FFC727]'
                  : 'bg-[#FFF6E5] text-[#141414] hover:bg-[#FFE08A]'
              }`}
            >
              {nome}
            </button>
          ))}
        </div>
        <div className="grid gap-9 md:grid-cols-2">
          {visiveis.map((o, i) => (
            <article
              key={o.capa}
              className={`flex flex-col gap-5 rounded-[4px_4px_36px_4px] border-[3px] border-[#141414] bg-white p-5 sm:flex-row ${
                sombraObra[i % sombraObra.length]
              }`}
            >
              <img
                src={o.capa}
                alt={o.alt}
                className="h-72 w-auto flex-none self-center border-[3px] border-[#141414] shadow-[5px_5px_0_#141414] sm:h-56 sm:self-start"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-terracota">{o.ano}</p>
                <h3 className="mt-1 font-pop text-xl font-extrabold leading-tight text-[#141414]">
                  {o.titulo}
                </h3>
                <p className="mt-2 text-base leading-snug">{o.desc}</p>
                <dl className="mt-3 space-y-0.5 text-[13px] text-muted-foreground">
                  {o.creditos.map(([k, v]) => (
                    <div key={k} className="flex gap-1.5">
                      <dt className="font-bold">{k}:</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        id="audiolivros"
        className="border-t-4 border-[#141414] bg-[#FFF6E5] px-5 py-14 sm:py-20"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-[1.3fr_1fr]">
          <div className="space-y-4">
            <Fita>APO Audiolivros</Fita>
            <h2 className="font-pop text-[38px] font-extrabold leading-[1.08] [font-stretch:82%] sm:text-5xl">
              Sua obra também pode ser ouvida
            </h2>
            <p className="max-w-[62ch] text-lg leading-relaxed">
              Produção de audiolivros sob consulta, com direção artística, revisão do texto narrado
              e vozes autorizadas. A equipe prepara o roteiro, trabalha as passagens narrativas e
              disponibiliza a versão para avaliação do autor na Minha área.
            </p>
            <FalarComEditor>
              <button type="button" className={classeBotaoFolha()}>
                Consultar produção de audiolivro <Seta />
              </button>
            </FalarComEditor>
          </div>
          <div className="space-y-4 rounded-[4px_36px_4px_36px] border-[3px] border-[#141414] bg-white p-6 shadow-[6px_6px_0_#1E9BD7]">
            <h3 className="text-2xl font-extrabold">Da página à voz</h3>
            <ul className="space-y-3 text-base font-bold">
              <li>Direção de interpretação e continuidade narrativa</li>
              <li>Revisão humana de fidelidade ao livro</li>
              <li>Escuta privada, aprovação e solicitação de ajustes</li>
            </ul>
            <p className="text-sm text-muted-foreground">
              Orçamento e prazo definidos conforme o projeto. A produção depende da autorização da
              obra e da voz.
            </p>
          </div>
        </div>
      </section>

      <section
        id="raio-x"
        className="relative overflow-hidden border-t-4 border-[#141414] py-16 sm:py-20"
        style={{ background: PADROES.listrasCeu }}
      >
        <LivroVoando
          esquerda={CORES.amarelo}
          direita={CORES.rosa}
          className="absolute right-5 top-4 w-[70px] sm:right-[12%] sm:top-10 sm:w-24"
          style={giro('10deg')}
        />
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 sm:px-6">
          <Fita>Próximo passo</Fita>
          <h2 className="rounded-[4px_32px_4px_32px] border-[3px] border-[#141414] bg-[#FFF6E5] px-[18px] py-3.5 font-pop text-[38px] font-extrabold leading-[1.08] text-[#141414] shadow-[6px_6px_0_#141414] [font-stretch:82%] sm:text-5xl">
            Comece pelo Raio-X, ou fale com um editor
          </h2>
          <div className="flex flex-col gap-5 sm:flex-row sm:flex-wrap">
            <a href="/raio-x" className={classeBotaoLivro(true)}>
              <MioloBotaoLivro tinta>Fazer o Raio-X gratuito</MioloBotaoLivro>
            </a>
            <FalarComEditor>
              <button type="button" className={classeBotaoFolha()}>
                Falar com um editor
                <Seta />
              </button>
            </FalarComEditor>
          </div>
        </div>
      </section>
    </div>
  )
}
