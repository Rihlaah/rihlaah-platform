import { toSitePackagesOverview } from '@/lib/services/hajj-overview/site-packages-view';

import type { HajjSeasonContent, HajjStep, PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #756: the public season view (buildPublicHajjSeasonView) in the site API's snake_case,
// field by field. Texts may contain [[Chip label]] markers (rendered as Nusuk button chips on
// the platform page); they are plain text, not HTML.

function toSiteStep(step: HajjStep) {
  return {
    key: step.key,
    number: step.number,
    phase: step.phase,
    title: step.title,
    place: step.place,
    duration_label: step.durationLabel,
    nusuk_label: step.nusukLabel,
    intro: step.intro,
    how: step.how,
    needs: step.needs.map((need) => ({ term: need.term, text: need.text })),
    nusuk_requirements: step.nusukRequirements,
    notes: step.notes,
    video_url: step.videoUrl,
    cta: step.cta
      ? { label: step.cta.label, target: step.cta.target, url: step.cta.url ?? null }
      : null,
    next_label: step.nextLabel,
  };
}

function toSiteContent(content: HajjSeasonContent) {
  return {
    hero_title: content.heroTitle,
    hero_intro: content.heroIntro,
    hero_body: content.heroBody,
    trust: {
      title: content.trust.title,
      intro: content.trust.intro,
      items: content.trust.items.map((item) => ({
        title: item.title,
        subtitle: item.subtitle,
        text: item.text,
      })),
    },
    price: { title: content.price.title, text: content.price.text },
    phases: content.phases,
    guide_title: content.guideTitle,
    guide_intro: content.guideIntro,
    faq: content.faq.map((item) => ({ question: item.question, answer: item.answer })),
    ritual_guide_url: content.ritualGuideUrl,
    team: {
      guides: content.team.guides.map(({ name, role, text, languages, photo }) => ({
        name,
        role,
        text,
        languages,
        photo,
      })),
      reviews: content.team.reviews.map(({ quote, author }) => ({ quote, author })),
    },
    days: content.days,
    custom_questions: content.customQuestions,
  };
}

function toSiteSeason(view: PublicHajjSeasonView) {
  const { season } = view;
  return {
    slug: season.slug,
    label: season.label,
    hijri_year: season.hijriYear,
    expected_start_date: season.expectedStartDate,
    expected_end_date: season.expectedEndDate,
    registration_opens_at: season.registrationOpensAt,
    registration_closes_at: season.registrationClosesAt,
    registration_state: view.registrationState,
    min_age: season.minAge,
    max_persons: season.maxPersons,
    privacy_url: season.privacyUrl,
    whatsapp_number: season.whatsappNumber,
    community_url: season.communityUrl,
    saudi_partner_names: season.saudiPartnerNames,
    passport_copy_requirement: season.passportCopyRequirement,
    photo_requirement: season.photoRequirement,
    features: season.features,
  };
}

export function toSiteHajjSeasonView(view: PublicHajjSeasonView, seasonUrl: string | null) {
  return {
    organization: {
      name: view.organization.name,
      email: view.organization.email,
      phone: view.organization.phone,
      template: view.organization.checkoutTemplate,
    },
    season: toSiteSeason(view),
    content: toSiteContent(view.content),
    steps: view.steps.map(toSiteStep),
    base_path: view.basePath,
    season_url: seasonUrl,
    packages: toSitePackagesOverview(view.packages),
  };
}
