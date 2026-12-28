/**
 * resume-catalog.js — Single source of truth for all published resumes
 * Used by the shared PDF viewer switcher and the /resumes/ hub page.
 */
(function (window) {
    'use strict';

    window.RESUME_SITE_ORIGIN = 'https://jeetintech.github.io';

    window.RESUME_CATALOG = [
        {
            slug: 'cv',
            title: 'Complete Master CV',
            shortTitle: 'Master CV',
            role: 'Comprehensive History & Credentials',
            description: 'Full 2-page curriculum vitae covering Neuroviai, client systems, architecture, open-source work, publications, and 40+ verified credentials.',
            pdfFile: 'Sangramjeet_Ghosh_CV.pdf',
            downloadName: 'Sangramjeet_Ghosh_Master_CV.pdf',
            pages: 2,
            sizeLabel: '235 KB',
            icon: 'bx-file',
            featured: true
        },
        {
            slug: 'agentic-resume',
            title: 'AI & Agentic Systems Engineer',
            shortTitle: 'AI & Agentic',
            role: 'Multi-Agent · LangGraph · RAG · LLMs',
            description: 'Focused 1-page resume highlighting LangGraph agent swarms, multi-tier LLM orchestration, hybrid RAG pipelines, and real-time voice AI.',
            pdfFile: 'AI_Agentic_Systems_Engineer.pdf',
            downloadName: 'Sangramjeet_Ghosh_AI_Agentic_Engineer.pdf',
            pages: 1,
            sizeLabel: '249 KB',
            icon: 'bx-bot',
            featured: true
        },
        {
            slug: 'fullstack-resume',
            title: 'Full-Stack Software Engineer',
            shortTitle: 'Full-Stack',
            role: 'React · Next.js · TypeScript · FastAPI',
            description: 'End-to-end product engineering across React 19, Next.js, TypeScript, FastAPI microservices, PostgreSQL, Redis, and cloud deployment.',
            pdfFile: 'Full_Stack_Software_Engineer.pdf',
            downloadName: 'Sangramjeet_Ghosh_Full_Stack_Engineer.pdf',
            pages: 1,
            sizeLabel: '222 KB',
            icon: 'bx-code-alt',
            featured: false
        },
        {
            slug: 'ml-resume',
            title: 'Data Scientist & ML Engineer',
            shortTitle: 'Data Science & ML',
            role: 'PyTorch · Deep Learning · CV · NLP',
            description: 'Applied ML, computer vision, NLP transformers, statistical modeling, experimentation pipelines, and production model serving.',
            pdfFile: 'Data_Scientist_Machine_Learning.pdf',
            downloadName: 'Sangramjeet_Ghosh_Data_Scientist_ML.pdf',
            pages: 1,
            sizeLabel: '210 KB',
            icon: 'bx-brain',
            featured: false
        },
        {
            slug: 'backend-resume',
            title: 'Backend Software Engineer',
            shortTitle: 'Backend',
            role: 'FastAPI · PostgreSQL · Redis · Docker',
            description: 'High-throughput asynchronous APIs, distributed queues, database design, auth, rate limiting, observability, and resilient failover.',
            pdfFile: 'Backend_Software_Engineer.pdf',
            downloadName: 'Sangramjeet_Ghosh_Backend_Engineer.pdf',
            pages: 1,
            sizeLabel: '214 KB',
            icon: 'bx-server',
            featured: false
        },
        {
            slug: 'frontend-resume',
            title: 'Frontend Software Engineer',
            shortTitle: 'Frontend',
            role: 'React 19 · Next.js · Tailwind · WebSockets',
            description: 'Interactive web interfaces, real-time streaming UX, performance engineering, design systems, and responsive motion architecture.',
            pdfFile: 'Frontend_Software_Engineer.pdf',
            downloadName: 'Sangramjeet_Ghosh_Frontend_Engineer.pdf',
            pages: 1,
            sizeLabel: '220 KB',
            icon: 'bx-layout',
            featured: false
        },
        {
            slug: 'desktop-resume',
            title: 'Desktop & Systems Automation',
            shortTitle: 'Desktop Systems',
            role: 'PySide6 · Qt6 · Python · Windows APIs',
            description: 'Native desktop applications, local-first workspaces, OS/process automation, SQLite engines, and media/CLI toolchains.',
            pdfFile: 'Desktop_Systems_Automation_Engineer.pdf',
            downloadName: 'Sangramjeet_Ghosh_Desktop_Automation.pdf',
            pages: 1,
            sizeLabel: '215 KB',
            icon: 'bx-terminal',
            featured: false
        },
        {
            slug: 'non-it-resume',
            title: 'Product, Strategy & Operations',
            shortTitle: 'Non-IT / Product',
            role: 'MVP Launches · Analytics · Client Delivery',
            description: 'Business-focused 1-page resume covering commercial product launches, pricing & operations, SQL analytics, compliance, and client management.',
            pdfFile: 'Non_IT_Resume.pdf',
            downloadName: 'Sangramjeet_Ghosh_Non_IT_Resume.pdf',
            pages: 1,
            sizeLabel: '51 KB',
            icon: 'bx-briefcase-alt-2',
            featured: false
        }
    ];
})(window);
