import { CELEBRITY_FAQ_TOPICS } from '@/lib/services/hajj/celebrity-faq';
import { PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';

import FaqContactCard from './FaqContactCard';
import FaqOverview from './FaqOverview';
import FaqTopic from './FaqTopic';

function questionCountBefore(topicIndex: number): number {
  return CELEBRITY_FAQ_TOPICS.slice(0, topicIndex).reduce(
    (count, topic) => count + topic.questions.length,
    0,
  );
}

// Card #847: "Veelgestelde vragen over de hadj", only on the page of Celebrity Hajj. Every other
// organization has FaqBlock.
export default function CelebrityFaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`${PAGE_CONTAINER} mt-[clamp(56px,7vw,100px)]`}
    >
      <h2
        id="faq-title"
        className="text-[clamp(38px,5vw,70px)] leading-[1.08] font-medium tracking-[-0.03em] text-[var(--hajj-ink)]"
      >
        Veelgestelde vragen <br />
        over <span className="text-[#A9862A]">de hadj</span>
      </h2>
      <FaqOverview />
      {CELEBRITY_FAQ_TOPICS.map((topic, index) => (
        <FaqTopic key={topic.id} topic={topic} firstNumber={questionCountBefore(index) + 1} />
      ))}
      <FaqContactCard />
    </section>
  );
}
