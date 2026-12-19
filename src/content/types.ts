import type { Art } from "../lib/scene";

export type NavLinkItem = { label: string; to: string };

export type LensProject = {
  index: string;
  item: string;
  score: number;
  metrics: { label: string; value: string }[];
};

export type ServiceItem = {
  index: string;
  title: string;
  description: string;
};

export type PortfolioFilter =
  | "Todos"
  | "Arquitectura Vertical"
  | "Interiorismo"
  | "Residencial";

export type PortfolioProject = {
  id: string;
  index: string;
  title: string;
  filterCategory: Exclude<PortfolioFilter, "Todos">;
  category: string;
  location: string;
  area: string;
  year: string;
  scope: string;
  summary: string;
  coverImage: string;
  gallery: [string, string, string];
};

export type ChatbotContent = {
  triggerLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  step1: { prompt: string; options: string[] };
  step2: { prompt: string; options: string[] };
  step3: { prompt: string; options: string[] };
  step4: {
    prompt: string;
    placeholder: string;
    submitLabel: string;
  };
  confirmation: {
    message: string;
    ctaLabel: string;
    ctaTo: string;
  };
};

export type PageSEO = {
  title: string;
  description: string;
  path: string;
  type?: string;
};

export type MaquetteMode = "day" | "night" | "structure";

export type DemoNoticeContent = {
  eyebrow: string;
  title: string;
  text: string;
  ctaLabel: string;
  secondaryLabel: string;
  secondaryUrl: string;
};

/** Everything the page says and shows: the brand, the copy, the tokens it changes, and the two pictures. */
export type Content = {
  brand: string;
  title: string;
  description: string;
  /** Design tokens that differ from tokens.css, as CSS custom properties. */
  vars: Record<string, string>;
  demoNotice: DemoNoticeContent;
  seo: {
    home: PageSEO;
    services: PageSEO;
    portfolio: PageSEO;
    contact: PageSEO;
  };
  nav: { links: NavLinkItem[]; cta: string; ctaTo: string };
  hero: {
    eyebrow: string;
    line1: [string, string];
    line2: string;
    lead: string;
    demo: string;
    demoTo: string;
    discover: string;
  };
  lens: {
    title: string;
    scoreLabel: string;
    items: LensProject[];
  };
  clarity: {
    line1: [string, string];
    line2: string;
    text: string;
    stats: { value: string; text: string }[];
  };
  services: {
    line1: [string, string];
    line2: string;
    text: string;
    items: ServiceItem[];
    maquette: {
      line1: [string, string];
      line2: string;
      text: string;
      hint: string;
      modes: { id: MaquetteMode; label: string }[];
      loadingLabel: string;
      fallbackTitle: string;
      fallbackText: string;
    };
    cta: { heading: string; text: string; label: string; to: string };
  };
  portfolio: {
    line1: [string, string];
    line2: string;
    text: string;
    filters: PortfolioFilter[];
    featuredVideo: {
      projectId: string;
      src: string;
      poster: string;
      badge: string;
      title: string;
      meta: string;
      summary: string;
    };
    projects: PortfolioProject[];
  };
  contact: {
    line1: [string, string];
    line2: string;
    text: string;
    studio: {
      title: string;
      locationsLabel: string;
      locations: string;
      hoursLabel: string;
      hours: string;
      emailLabel: string;
      email: string;
      note: string;
    };
    form: {
      nameLabel: string;
      namePlaceholder: string;
      emailLabel: string;
      emailPlaceholder: string;
      typeLabel: string;
      types: string[];
      messageLabel: string;
      messagePlaceholder: string;
      submitLabel: string;
      successTitle: string;
      successText: string;
      resetLabel: string;
    };
  };
  chatbot: ChatbotContent;
  footer: {
    creditPrefix: string;
    creditLinkLabel: string;
    creditLinkUrl: string;
  };
  /** The night and day pictures, rendered in code: a scene for src/lib/scene.ts. */
  art: Art;
};
