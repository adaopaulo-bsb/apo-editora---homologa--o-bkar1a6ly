/* Falar com um editor: escolha entre os dois editores e abra o WhatsApp */
import type { ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Seta } from '@/components/pop'

const editores = [
  {
    nome: 'Adão Paulo Oliveira',
    papel: 'Editor',
    telefone: '5561999656652',
    retrato: '/equipe/adao.jpg',
    cor: '#FFC727',
    sombra: 'shadow-[5px_5px_0_#FFC727]',
  },
  {
    nome: 'Tati Rocha',
    papel: 'Editora-associada',
    telefone: '5561999395260',
    retrato: '/equipe/tati.jpg',
    cor: '#EC3D8A',
    sombra: 'shadow-[5px_5px_0_#EC3D8A]',
  },
]

const mensagem = 'Olá! Vim pelo site da APO Editora e gostaria de falar sobre a minha obra.'

export default function FalarComEditor({ children }: { children: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Falar com um editor</DialogTitle>
          <DialogDescription className="text-base text-muted-foreground">
            Escolha com quem você quer conversar. A conversa abre no WhatsApp.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {editores.map((e) => (
            <a
              key={e.telefone}
              href={`https://wa.me/${e.telefone}?text=${encodeURIComponent(mensagem)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`botao-pop flex items-center gap-4 rounded-[4px_24px_4px_24px] border-[3px] border-[#141414] bg-white p-4 text-[#141414] ${e.sombra}`}
            >
              <img
                src={e.retrato}
                alt=""
                className="h-16 w-16 flex-none rounded-full border-[3px] border-[#141414] object-cover"
                style={{ boxShadow: `0 0 0 4px ${e.cor}` }}
              />
              <span className="min-w-0 flex-1">
                <span
                  className="inline-block border-2 border-[#141414] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[1px]"
                  style={{ background: e.cor }}
                >
                  {e.papel}
                </span>
                <span className="mt-1 block text-xl font-extrabold leading-tight">{e.nome}</span>
                <span className="block text-sm text-muted-foreground">Conversar no WhatsApp</span>
              </span>
              <Seta />
            </a>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
