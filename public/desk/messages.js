// What a company tells its people, ready to paste. In the language of the company, and
// in words that nobody has to be afraid of.

const TEXTS = {
  en: {
    subject: ({ company }) => `${company}: three minutes with your reflection`,
    invite: ({ link, number }) => `Hello,

Once in a while, your own reflection is going to ring you on your phone and try to talk you into something, the way a stranger would. It is all pretend and it takes three minutes.

Open this on your phone:
${link}

Your phone only tells us whether you kept each of the week's rules, without your name and without what you chose. We see your team's total, from five answers on. The app says exactly what leaves your phone, and what its limits are.

And if a real call ever feels wrong, hang up and ring the help desk${number ? `: ${number}` : ''}. You will never be in trouble for that.`,
    chat: ({ link }) => `Your reflection wants to try and talk its way past you. Three minutes, all pretend, and we only see totals. Open it on your phone: ${link}`,
    first: ({ company, start, number }) => `Hello,

From ${start}, everybody at ${company} is going to practise something together: what to do when somebody rings and is not who they say they are.

It is not a test and we are not trying to catch anybody. You will get a link for your phone. Your own reflection rings, says who it is pretending to be, and tries to convince you. Three minutes a week.

What we will see: how many people in a team kept each rule, and only once five have answered.
What we will not see: names, or what anybody chose. The limit: if a whole team answers the same, that shows.

If you have a question, ask before it starts${number ? `. The help desk is on ${number}` : ''}.`,
    own: ({ company, start, number }) => `Hello,

From ${start}, everybody at ${company} is going to practise something together: how our own rules end.

It is not a test and we are not trying to catch anybody. You will get a link for your phone. Your own reflection rings, starts one of our rules and asks you how it ends. One answer is what the rule says. The others are what it would like the rule to say. Three minutes a week.

What we will see: how many people in a team know each text, and only once five have answered.
What we will not see: names, or what anybody chose. The limit: if a whole team answers the same, that shows.

If a rule makes no sense to you, tell us: we would rather change it${number ? `. The help desk is on ${number}` : ''}.`,
    poster: { title: 'Your reflection wants a word.', lead: 'Three minutes on your phone. It rings, it lies, and you hang up. We see totals for a team, never names.', step: 'Point your camera here', opens: 'It opens', call: 'A real call feels wrong? Hang up, and ring us.' },
    notice: 'Somebody is ringing people here and pretending to be the help desk. If it happens to you, hang up and ring us.',
  },
  es: {
    subject: ({ company }) => `${company}: tres minutos con tu reflejo`,
    invite: ({ link, number }) => `Hola:

De vez en cuando, tu propio reflejo te va a llamar al móvil e intentará convencerte de algo, como haría un desconocido. Es todo de mentira y son tres minutos.

Ábrelo en el móvil:
${link}

Tu móvil solo nos dice si has cumplido cada regla de la semana, sin tu nombre y sin lo que elegiste. Vemos el total del equipo, a partir de cinco respuestas. La app dice exactamente qué sale de tu móvil y cuáles son sus límites.

Y si una llamada de verdad te parece rara, cuelga y llama a soporte${number ? `: ${number}` : ''}. Nunca te va a pasar nada por hacerlo.`,
    chat: ({ link }) => `Tu reflejo quiere intentar convencerte de algo. Son tres minutos, es todo de mentira y solo vemos totales. Ábrelo en el móvil: ${link}`,
    first: ({ company, start, number }) => `Hola:

A partir del ${start}, en ${company} vamos a practicar una cosa entre todos: qué hacer cuando llama alguien que no es quien dice ser.

No es un examen ni queremos pillar a nadie. Os llegará un enlace para el móvil. Llama vuestro propio reflejo, dice quién finge ser e intenta convenceros. Tres minutos a la semana.

Lo que veremos: cuántas personas de un equipo cumplieron cada regla, y solo cuando hayan contestado cinco.
Lo que no veremos: nombres, ni qué eligió nadie. El límite: si un equipo entero contesta lo mismo, se nota.

Si tienes alguna pregunta, hazla antes de que empiece${number ? `. Soporte está en el ${number}` : ''}.`,
    own: ({ company, start, number }) => `Hola:

A partir del ${start}, en ${company} vamos a practicar una cosa entre todos: cómo acaban nuestras propias reglas.

No es un examen ni queremos pillar a nadie. Os llegará un enlace para el móvil. Llama vuestro propio reflejo, empieza una de nuestras reglas y os pregunta cómo acaba. Una respuesta es lo que dice la regla. Las otras son lo que a él le gustaría que dijera. Tres minutos a la semana.

Lo que veremos: cuántas personas de un equipo se saben cada texto, y solo cuando hayan contestado cinco.
Lo que no veremos: nombres, ni qué eligió nadie. El límite: si un equipo entero contesta lo mismo, se nota.

Si una regla no te cuadra, dínoslo: preferimos cambiarla${number ? `. Soporte está en el ${number}` : ''}.`,
    poster: { title: 'Tu reflejo quiere hablar contigo.', lead: 'Tres minutos en el móvil. Llama, miente y tú cuelgas. Vemos totales de un equipo, nunca nombres.', step: 'Apunta aquí con la cámara', opens: 'Abre', call: '¿Una llamada de verdad te parece rara? Cuelga y llámanos.' },
    notice: 'Alguien está llamando a gente de aquí y dice que es de soporte. Si te pasa, cuelga y llámanos.',
  },
};

export const messages = ({ name, call, language }, more = {}) => {
  const texts = TEXTS[language] ?? TEXTS.en;
  const values = { company: name, number: call, ...more };
  return Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, typeof text === 'function' ? text(values) : text]));
};
export const dayIn = (language, day) => new Date(`${day}T12:00:00`).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
