// The four service divisions, used by the Services page and the homepage.
// Edit the wording here; both pages update together.

export interface ServiceGroup {
  /** Optional sub-heading inside a division (used by AI Training). */
  title?: string;
  items: string[];
}

export interface ServiceDivision {
  id: string; // used for /services#id links
  letter: string;
  title: string;
  summary: string;
  icon: 'creative' | 'tech' | 'ai' | 'stem';
  groups: ServiceGroup[];
}

export const BRAND = {
  title: 'Multidisciplinary Creative Technologist & Innovation Specialist',
  shortTitle: 'Creative Technologist & Innovation Specialist',
  tagline: 'Creative Thinking. Intelligent Technology. Practical Innovation.',
  positioning:
    'I help individuals, startups, businesses and educational institutions transform ideas into practical solutions through creative innovation, technology, artificial intelligence and education.',
};

export const SERVICE_DIVISIONS: ServiceDivision[] = [
  {
    id: 'creative-innovation',
    letter: 'A',
    title: 'Creative Innovation & Product Development',
    summary: 'From a rough idea to a designed, modelled and printed product.',
    icon: 'creative',
    groups: [
      {
        items: [
          'Creative concept development',
          'Product innovation',
          'Product design and development',
          '3D modelling and design',
          '3D printing and prototyping',
          'Digital creative design',
          'Personalised products and keepsakes',
          'Creative problem-solving',
        ],
      },
    ],
  },
  {
    id: 'technology-engineering',
    letter: 'B',
    title: 'Technology & Engineering Solutions',
    summary: 'Electronics, embedded systems, robotics and software that work in the real world.',
    icon: 'tech',
    groups: [
      {
        items: [
          'Electronics development',
          'PCB design using KiCad',
          'ESP32 and Arduino programming',
          'Embedded systems development',
          'IoT development',
          'Robotics and automation',
          'CAD and mechanical modelling',
          'Software and web application development',
          'Technical troubleshooting and prototyping',
        ],
      },
    ],
  },
  {
    id: 'ai-training-consulting',
    letter: 'C',
    title: 'AI Training & Business Consulting',
    summary: 'Practical AI skills for individuals, and AI workflows for teams and businesses.',
    icon: 'ai',
    groups: [
      {
        title: 'Individual AI tuition',
        items: [
          'ChatGPT and Gemini training',
          'Prompt engineering',
          'AI-assisted research',
          'AI for writing and productivity',
          'AI for content creation',
          'AI for learning and professional development',
        ],
      },
      {
        title: 'Business AI training',
        items: [
          'AI for office productivity',
          'AI for marketing and content creation',
          'AI for customer communication',
          'AI for business research',
          'AI for reporting and documentation',
          'Responsible AI practices',
        ],
      },
      {
        title: 'Business AI consulting',
        items: [
          'Business workflow assessment',
          'Identification of repetitive tasks',
          'AI tool recommendations',
          'AI workflow design',
          'AI workflow implementation',
          'Staff training and documentation',
        ],
      },
    ],
  },
  {
    id: 'stem-education',
    letter: 'D',
    title: 'STEM & Technology Education',
    summary: 'Hands-on robotics, electronics and coding education for schools, teachers and learners.',
    icon: 'stem',
    groups: [
      {
        items: [
          'Robotics education',
          'Arduino and electronics training',
          'Programming lessons',
          'AI literacy',
          'STEM workshops',
          'School robotics programmes',
          'Teacher technology training',
          'Educational resource development',
        ],
      },
    ],
  },
];
