import { useLocale } from '../../i18n/useLocale'
import { Button, Icon } from './controls'
import { finishNames, finishOrder, finishes, tileOrder, type Finish } from './surfaces'

export function FinishSamples({ room, current, onChoose, disabled }: {
  room: string; current?: Finish; onChoose: (key: Finish) => void; disabled?: boolean
}) {
  const { locale } = useLocale()
  const order = ['bathroom', 'kitchen', 'wc'].includes(room) ? tileOrder : finishOrder
  return <div className="finishes">
    {order.map(key => <Button key={key} active={current === key} disabled={disabled} onClick={() => onChoose(key)}>
      <span className={'sample ' + key} style={{ backgroundColor: finishes[key].color }} />{finishNames[locale][key]}
      {current === key && <b><Icon name="check" size={13} /></b>}
    </Button>)}
  </div>
}
