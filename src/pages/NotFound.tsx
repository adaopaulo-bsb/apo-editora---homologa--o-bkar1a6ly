/* Página 404: endereço inexistente, no visual "Pop do Cerrado" */
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CORES, Destaque, LivroVoando, Seta, classeBotaoLivro } from '@/components/pop'

const NotFound = () => {
  const location = useLocation()

  useEffect(() => {
    console.error('404: endereço inexistente:', location.pathname)
  }, [location.pathname])

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 font-pop text-[#141414]">
      <div className="relative flex max-w-md flex-col items-start gap-5">
        <LivroVoando
          esquerda={CORES.rosa}
          direita={CORES.ceu}
          className="absolute -top-16 right-0 w-20"
        />
        <p className="text-[64px] font-extrabold leading-none [font-stretch:82%]">
          <Destaque cor={CORES.amarelo} giro={-3}>
            404
          </Destaque>
        </p>
        <h1 className="text-[32px] font-extrabold leading-tight [font-stretch:85%]">
          Esta página saiu da estante
        </h1>
        <p className="text-[17px] leading-relaxed text-muted-foreground">
          O endereço que você abriu não existe ou mudou de lugar.
        </p>
        <Link to="/" className={classeBotaoLivro()}>
          <span className="flex flex-1 items-center justify-between gap-3 pl-5 pr-4">
            Voltar ao início
            <Seta />
          </span>
        </Link>
      </div>
    </main>
  )
}

export default NotFound
