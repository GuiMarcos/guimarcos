import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const README_PATH = resolve('README.md');
const CONFIG_PATH = resolve('scripts/featured-projects.json');
const START_MARKER = '<!-- START_FEATURED_PROJECTS -->';
const END_MARKER = '<!-- END_FEATURED_PROJECTS -->';
const OWNER = process.env.GITHUB_OWNER || 'guimarcos';

const TOPIC_LABELS = {
    'ui-ux': 'UI/UX',
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    html5: 'HTML5',
    nodejs: 'Node.js',
    'node-js': 'Node.js',
    sql: 'SQL',
    postgresql: 'PostgreSQL',
    mysql: 'MySQL',
    n8n: 'n8n',
    uml: 'UML',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    oop: 'POO',
};

function formatTopic(topic) {
    const normalized = String(topic || '').trim().toLowerCase();
    if (!normalized) {
        return '';
    }

    if (TOPIC_LABELS[normalized]) {
        return TOPIC_LABELS[normalized];
    }

    const tokens = normalized.split('-').filter(Boolean);
    return tokens
        .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
        .join(' ');
}

function formatStack(topics) {
    if (!Array.isArray(topics) || topics.length === 0) {
        return 'Sem stack definida';
    }

    const labels = topics
        .map(formatTopic)
        .filter(Boolean)
        .slice(0, 4);

    return labels.length > 0 ? labels.join(' • ') : 'Sem stack definida';
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

async function fetchRepo(repoName) {
    const url = `https://api.github.com/repos/${OWNER}/${repoName}`;

    const response = await fetch(url, {
        headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `${OWNER}-readme-updater`,
        },
    });

    if (!response.ok) {
        throw new Error(`Falha ao buscar ${repoName}: ${response.status} ${response.statusText}`);
    }

    return response.json();
}

function buildCard(project, repoData) {
    const title = project.title || repoData.name;
    const emoji = project.emoji || '🚀';
    const repoUrl = repoData.html_url;
    const stack = formatStack(repoData.topics || []);
    const description = repoData.description || 'Sem descrição.';

    return [
        '    <td width="50%" valign="top" bgcolor="#30363d">',
        `      <h4 align="center">${emoji} <a href="${escapeHtml(repoUrl)}">${escapeHtml(title)}</a></h4>`,
        `      <p align="center"><b>${escapeHtml(stack)}</b></p>`,
        `      <p>${escapeHtml(description)}</p>`,
        '    </td>',
    ].join('\n');
}

function buildTable(cards) {
    const rows = [];

    for (let i = 0; i < cards.length; i += 2) {
        const left = cards[i];
        const right = cards[i + 1] || '    <td width="50%" valign="top" bgcolor="#30363d"></td>';

        rows.push('<tr bgcolor="#30363d">');
        rows.push(left);
        rows.push('    <td width="1" bgcolor="#000000"></td>');
        rows.push(right);
        rows.push('</tr>');
    }

    return [
        '<table width="100%" cellspacing="0" cellpadding="12" border="1" bordercolor="#000000" bgcolor="#30363d">',
        ...rows,
        '</table>',
    ].join('\n');
}

async function main() {
    const [readme, configRaw] = await Promise.all([
        readFile(README_PATH, 'utf8'),
        readFile(CONFIG_PATH, 'utf8'),
    ]);

    if (!readme.includes(START_MARKER) || !readme.includes(END_MARKER)) {
        throw new Error(`Marcadores não encontrados no README: ${START_MARKER} / ${END_MARKER}`);
    }

    const projects = JSON.parse(configRaw);
    if (!Array.isArray(projects) || projects.length === 0) {
        throw new Error('Arquivo de projetos vazio ou inválido.');
    }

    const repoDataList = await Promise.all(
        projects.map((project) => {
            if (!project.repo) {
                throw new Error('Cada item em featured-projects.json precisa de "repo".');
            }

            return fetchRepo(project.repo);
        })
    );

    const cards = projects.map((project, index) => buildCard(project, repoDataList[index]));
    const table = buildTable(cards);

    const replacement = `${START_MARKER}\n${table}\n${END_MARKER}`;
    const updated = readme.replace(
        new RegExp(`${START_MARKER}[\\s\\S]*?${END_MARKER}`, 'm'),
        replacement
    );

    await writeFile(README_PATH, updated, 'utf8');
    console.log('README atualizado com sucesso.');
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
