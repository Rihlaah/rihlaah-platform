import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';

// Celebrity Hajj's own number. The WhatsApp number of the season is for the other help buttons.
const PHONE_LABEL = '020 616 7899';
const PHONE_LINK = 'tel:0206167899';
const WHATSAPP_NUMBER = '31206167899';

export default function FaqContactCard() {
  return (
    <div className="mt-[50px] flex flex-col items-start justify-between gap-8 rounded-[30px] bg-[var(--hajj-accent)] px-[clamp(24px,4.5vw,64px)] py-[clamp(36px,4.5vw,64px)] text-[var(--hajj-ink)] lg:flex-row lg:items-center lg:gap-12">
      <h3 className="text-[clamp(34px,4vw,56px)] leading-[1.08] font-bold tracking-[-0.035em] text-inherit">
        Kom je er niet uit? <br />
        Wij helpen je
      </h3>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <a
          href={whatsappLink(WHATSAPP_NUMBER) ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          data-hajj-event="whatsapp_click"
          data-hajj-target="faq"
          className={`${FOCUS_RING} rounded-[15px] bg-[var(--hajj-ink)] px-[26px] py-[19px] text-[18px] leading-[1.2] font-medium tracking-normal text-[#FCF9EF] hover:opacity-90`}
        >
          Stel je vraag via WhatsApp
        </a>
        <a
          href={PHONE_LINK}
          className={`${FOCUS_RING} py-1.5 text-[28px] leading-[1.2] font-bold tracking-[-0.02em] whitespace-nowrap hover:text-[#6A5514]`}
        >
          {PHONE_LABEL}
        </a>
      </div>
    </div>
  );
}
