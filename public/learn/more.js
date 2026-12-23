// The other ways to learn: sign-in requests, texts read through its eyes, one kind
// exception, true cases, and the card to keep. English first, Spanish second.

/* ---- Yours or not: a day of sign-in requests ---- */

// "place" is always your own city: whoever is behind it can fake that too. The only
// thing that tells them apart is what you were doing.
export const PROMPTS = [
  { id: 'typing', at: '08:58', yours: true, says: ['You’re at your laptop and you’ve just typed your password.', 'Estás delante del portátil y acabas de escribir tu contraseña.'], why: ['That one was yours: you’d just started it.', 'Ese era tuyo: lo acababas de empezar.'] },
  { id: 'meeting', at: '10:20', yours: false, says: ['You’re in a meeting and the laptop is shut.', 'Estás en una reunión y el portátil está cerrado.'], why: ['Somebody typed your password. You didn’t.', 'Alguien ha escrito tu contraseña. Tú no.'] },
  { id: 'helpdesk', at: '11:30', yours: false, says: ['Somebody rings, says they’re the help desk, and asks you to tap yes. It’s a test.', 'Alguien llama, dice que es de soporte y te pide que le des a sí. Es una prueba.'], why: ['There is no such test. Hang up and ring them yourself.', 'Esa prueba no existe. Cuelga y llama tú.'] },
  { id: 'lunch', at: '13:05', yours: false, says: ['You’re having lunch. It says it’s from your own city.', 'Estás comiendo. Pone que es desde tu ciudad.'], why: ['The city can be faked. What you were doing can’t.', 'La ciudad se puede falsear. Lo que estabas haciendo, no.'] },
  { id: 'expenses', at: '15:30', yours: true, says: ['You’ve just opened the expenses page and it asked you to sign in.', 'Acabas de abrir la página de gastos y te ha pedido entrar.'], why: ['Yours again. You opened the page.', 'Tuyo otra vez. Tú has abierto la página.'] },
  { id: 'colleague', at: '16:10', yours: false, says: ['A colleague is locked out and asks you to approve theirs on your phone.', 'Alguien de tu equipo no puede entrar y te pide que apruebes el suyo en tu móvil.'], why: ['What pops up on your phone opens your account, not theirs.', 'Lo que salta en tu móvil abre tu cuenta, no la suya.'] },
  { id: 'bus', at: '18:40', yours: false, says: ['You’re on the bus. The laptop is in your bag.', 'Vas en el autobús. El portátil está en la mochila.'], why: ['Your bag doesn’t sign in anywhere.', 'Tu mochila no inicia sesión en ningún sitio.'] },
  { id: 'newphone', at: '19:15', yours: true, says: ['New phone. You’re adding your work e-mail and you’ve just typed the password.', 'Móvil nuevo. Estás añadiendo el correo del trabajo y acabas de escribir la contraseña.'], why: ['Yours. It was strange, but you were the one doing it.', 'Tuyo. Era raro, pero lo estabas haciendo tú.'] },
  { id: 'night', at: '23:40', yours: false, says: ['You’re in bed. It’s the fifth one in ten minutes.', 'Estás en la cama. Es el quinto en diez minutos.'], why: ['Somebody has your password and is hoping that you’re tired. Tell the help desk.', 'Alguien tiene tu contraseña y espera que tengas sueño. Avisa a soporte.'] },
];

/* ---- Through its eyes: which words would it use? ---- */

// Texts a company or its people put out by themselves. [words, what it does with them];
// plain strings are just text, and { no: … } is a tempting piece that is no use to it.
export const SPOTS = [
  { id: 'away', title: ['An out-of-office reply', 'Una respuesta automática'], text: [
    ['I’m on holiday ', ['until the 14th', 'Until the 14th nobody can ask them.'], ', ', ['with no signal', 'And ringing them back won’t work.'], '. ', { no: 'Thank you for your patience', why: 'Lovely manners. No use to me.' }, '. For payments, write to ', ['Nico in accounts', 'A name and a team. I’ll say that Nico sent me.'], '. For the rest, ', { no: 'I’ll answer when I’m back', why: 'So will everybody.' }, '.'],
    ['Estoy de vacaciones ', ['hasta el 14', 'Hasta el 14 nadie puede preguntarle.'], ' y ', ['sin cobertura', 'Y no servirá devolverle la llamada.'], '. ', { no: 'Gracias por tu paciencia', why: 'Qué educación. No me sirve.' }, '. Para pagos, escribe a ', ['Nico, de contabilidad', 'Un nombre y un departamento. Diré que me manda Nico.'], '. Para lo demás, ', { no: 'contestaré a la vuelta', why: 'Como todo el mundo.' }, '.'],
  ] },
  { id: 'newjob', title: ['A happy post', 'Una publicación feliz'], text: [
    [['Two weeks in', 'New, and keen to help.'], ' and ', { no: 'I finally know where the coffee is', why: 'I don’t drink it.' }, '. ', ['Zinate', 'Now I know which tool to talk about.'], ' is slower than I expected, but ', ['Noor has been so patient', 'Now I know who to be.'], '. ', { no: 'Best team ever', why: 'They all say that.' }, '!'],
    [['Dos semanas aquí', 'Acaba de llegar, y con ganas de ayudar.'], ' y ', { no: 'ya sé dónde está el café', why: 'No tomo.' }, '. ', ['Zinate', 'Ya sé de qué programa hablar.'], ' va más lento de lo que esperaba, pero ', ['Noor ha tenido una paciencia enorme', 'Ya sé quién voy a ser.'], '. ¡', { no: 'El mejor equipo del mundo', why: 'Todos dicen lo mismo.' }, '!'],
  ] },
  { id: 'voicemail', title: ['The help desk’s voicemail', 'El contestador de soporte'], text: [
    ['You’ve reached the help desk. ', { no: 'Your call matters to us', why: 'It matters more to me.' }, '. We’re here ', ['from eight to six', 'So I ring at ten past six.'], '. After that, ', ['our partner Calloway answers', 'They’ve never met anybody who works here.'], '. Please have ', ['your staff number ready', 'So that’s the question. I’ll look one up.'], '.'],
    ['Has llamado a soporte. ', { no: 'Tu llamada es importante', why: 'Para mí, más.' }, '. Estamos ', ['de ocho a seis', 'Entonces llamo a las seis y diez.'], '. Fuera de ese horario ', ['responde nuestro proveedor, Calloway', 'No conocen a nadie de esta empresa.'], '. Ten a mano ', ['tu número de empleado', 'Así que esa es la pregunta. Buscaré uno.'], '.'],
  ] },
  { id: 'jobad', title: ['A job ad', 'Una oferta de empleo'], text: [
    ['We’re looking for ', { no: 'a friendly person', why: 'I can be very friendly. It isn’t news.' }, ' for the help desk. You’ll work with ', ['Zinate and Helpline', 'Two tools I can now mention by name.'], ' and report to ', ['Olga Ferrer', 'The name that makes people hurry.'], '. ', ['Resets are half of the job', 'And I’ll sound like the other half.'], '. ', { no: 'Free fruit on Fridays', why: 'Enjoy the fruit.' }, '.'],
    ['Buscamos a ', { no: 'una persona amable', why: 'Yo puedo ser muy amable. No es noticia.' }, ' para soporte. Trabajarás con ', ['Zinate y Helpline', 'Dos programas que ya puedo nombrar.'], ' y dependerás de ', ['Olga Ferrer', 'El nombre que hace que la gente corra.'], '. ', ['La mitad del trabajo es cambiar contraseñas', 'Y yo sonaré como la otra mitad.'], '. ', { no: 'Fruta gratis los viernes', why: 'Que aproveche la fruta.' }, '.'],
  ] },
  { id: 'photo', title: ['An office photo', 'Una foto de la oficina'], text: [
    ['Five people smile at the camera. ', { no: 'One of them is holding a plant', why: 'Nice plant.' }, '. Behind them, a whiteboard says “', ['move to Zinate on Thursday', 'On Thursday everything will be odd, so nothing will look odd.'], '” and “', ['codes: ask Noor', 'Noor gives out the codes. Thank you.'], '”. Somebody’s ', ['badge can be read', 'Now I know how a staff number looks here.'], '.'],
    ['Cinco personas sonríen a la cámara. ', { no: 'Una sujeta una planta', why: 'Bonita planta.' }, '. Detrás, en la pizarra, pone «', ['cambio a Zinate el jueves', 'El jueves todo será raro, así que nada parecerá raro.'], '» y «', ['códigos: preguntar a Noor', 'Noor da los códigos. Gracias.'], '». Se lee ', ['una tarjeta de empleado', 'Ya sé cómo es un número de empleado aquí.'], '.'],
  ] },
  { id: 'helpful', title: ['A helpful answer on the phone', 'Una respuesta amable por teléfono'], text: [
    [{ no: 'Good morning', why: 'Good morning.' }, '. They’re ', ['off until Monday', 'Nobody to contradict me until Monday.'], ', but ', ['Iris is covering', 'I’ll ask for Iris by name.'], '. If it’s for a password, ', ['we only ask for the staff number', 'You’ve just told me the exam.'], '. ', { no: 'Have a lovely day', why: 'I will now.' }, '.'],
    [{ no: 'Buenos días', why: 'Buenos días.' }, '. ', ['No vuelve hasta el lunes', 'Hasta el lunes nadie me va a contradecir.'], ', pero ', ['le sustituye Iris', 'Preguntaré por Iris.'], '. Si es por una contraseña, ', ['solo pedimos el número de empleado', 'Me acabas de contar el examen.'], '. ', { no: 'Que tengas un buen día', why: 'Ahora sí.' }, '.'],
  ] },
];

/* ---- One kind exception: the words that spoil a good rule ---- */

// Added to the company's own sentences, in the language its page is written in.
export const EXCEPTIONS = {
  en: [', unless it is urgent', ', unless you know the voice', ', unless a director asks', ', unless the queue is long', ', unless it is only for today', ', unless they sound upset'],
  es: [', salvo que sea urgente', ', salvo que conozcas la voz', ', salvo que lo pida dirección', ', salvo que haya mucha cola', ', salvo que sea solo por hoy', ', salvo que hable con mucho agobio'],
};
export const EXCEPTION_REPLIES = [
  ['Then I’m in a hurry.', 'Entonces tengo prisa.'],
  ['Then you know my voice. We go back a long way.', 'Entonces conoces mi voz. Nos conocemos de toda la vida.'],
  ['Then I’m a director.', 'Entonces soy de dirección.'],
  ['Then I’ll ring on a Monday morning.', 'Entonces llamaré un lunes por la mañana.'],
  ['Then it’s only for today. Every day.', 'Entonces es solo por hoy. Todos los días.'],
  ['Then I’ll cry a little.', 'Entonces lloraré un poco.'],
];

/* ---- It happened: public cases, told by whoever investigated or suffered them ---- */

export const CASES = [
  { id: 'twitter', rule: 'check_the_desk', when: ['July 2020', 'Julio de 2020'], who: ['Twitter', 'Twitter'],
    tells: [
      ['Staff got calls from “the help desk”, about a problem with the VPN. People were working from home, and problems with it were common.', 'Varios empleados recibieron llamadas de «soporte» por un problema con la VPN. Se trabajaba desde casa y esos problemas eran habituales.'],
      ['They were sent to a page that looked just like the real one. Some typed their password there, and approved the request on their phone.', 'Les mandaron a una página igual que la de verdad. Algunos escribieron allí su contraseña y aprobaron el aviso en el móvil.'],
    ],
    ask: ['You get that call. What stops it?', 'Recibes esa llamada. ¿Qué la para?'],
    answers: [
      { right: true, say: ['Hanging up and ringing the help desk myself', 'Colgar y llamar yo a soporte'], back: ['The real help desk would have said: we didn’t ring you.', 'El soporte de verdad habría dicho: no te hemos llamado.'] },
      { say: ['Checking that the page looks right', 'Comprobar que la página se ve bien'], back: ['It looked right. It was a copy.', 'Se veía bien. Era una copia.'] },
      { say: ['Asking the caller a few questions', 'Hacerle unas preguntas a quien llama'], back: ['They knew things about the people they rang. That’s how they were believed.', 'Sabían cosas de las personas a las que llamaban. Por eso les creyeron.'] },
    ],
    source: { name: ['New York’s financial regulator, 2020 report', 'Informe del regulador financiero de Nueva York, 2020'], url: 'https://www.dfs.ny.gov/system/files/documents/2026/07/Twitter-Investigation-Report.pdf' } },
  { id: 'uber', rule: 'own_prompts', when: ['September 2022', 'Septiembre de 2022'], who: ['Uber', 'Uber'],
    tells: [
      ['Somebody had the password of a contractor. They tried to sign in, again and again.', 'Alguien tenía la contraseña de un colaborador externo. Intentó entrar una y otra vez.'],
      ['Each time, the contractor got a request to approve it. At first it stopped them. In the end, the contractor accepted one.', 'Cada vez, esa persona recibía un aviso para aprobarlo. Al principio lo frenó. Al final, aceptó uno.'],
    ],
    ask: ['Your phone won’t stop asking. What stops it?', 'Tu móvil no para de preguntar. ¿Qué lo para?'],
    answers: [
      { right: true, say: ['Saying no, and telling the help desk that somebody has my password', 'Decir que no y avisar a soporte de que alguien tiene mi contraseña'], back: ['With a new password, those requests should stop.', 'Con otra contraseña, esos avisos deberían acabarse.'] },
      { say: ['Accepting one, so that it stops', 'Aceptar uno, para que pare'], back: ['That’s the one it was waiting for.', 'Ese es el que estaba esperando.'] },
      { say: ['Waiting: nobody insists for ever', 'Esperar: nadie insiste para siempre'], back: ['It insisted for longer than the contractor.', 'Insistió más tiempo que esa persona.'] },
    ],
    source: { name: ['Uber’s own statement, filed with the SEC', 'Comunicado de Uber, registrado en la SEC'], url: 'https://www.sec.gov/Archives/edgar/data/1543151/000155278122000558/e22427_ex99-1.htm' } },
  { id: 'retool', rule: 'own_prompts', when: ['August 2023', 'Agosto de 2023'], who: ['Retool', 'Retool'],
    tells: [
      ['Staff got a text from “IT” with a link. One person followed it and signed in. Then the phone rang.', 'La plantilla recibió un SMS de «informática» con un enlace. Una persona lo siguió y entró. Entonces sonó el teléfono.'],
      ['The company says the voice was a faked copy of somebody from IT. During the call, the employee gave one more code.', 'La empresa dice que la voz era una copia falsa de alguien de informática. Durante la llamada, esa persona dio un código más.'],
    ],
    ask: ['A voice you know asks for a code. What stops it?', 'Una voz que conoces te pide un código. ¿Qué la para?'],
    answers: [
      { right: true, say: ['Reading a code to nobody, whoever it sounds like', 'No leerle un código a nadie, suene a quien suene'], back: ['A code is a key. Nobody else needs yours.', 'Un código es una llave. Nadie más necesita el tuyo.'] },
      { say: ['Recognising the voice', 'Reconocer la voz'], back: ['The company says it was faked. A voice proves nothing.', 'Según la empresa, era falsa. Una voz no demuestra nada.'] },
      { say: ['Giving it, since I’d already signed in', 'Darlo, si total ya había entrado'], back: ['That was the one that was missing.', 'Era justo el que faltaba.'] },
    ],
    source: { name: ['Retool’s own account', 'Lo cuenta la propia Retool'], url: 'https://retool.com/blog/mfa-isnt-mfa' } },
  { id: 'okta', rule: 'phone_callback', when: ['Summer 2023', 'Verano de 2023'], who: ['Several US companies', 'Varias empresas de EE. UU.'],
    tells: [
      ['Somebody rang their help desks to have the second step of the sign-in reset, on accounts with a lot of power.', 'Alguien llamó a sus centros de soporte para que reiniciaran el segundo paso de acceso de cuentas con mucho poder.'],
      ['Some accounts were taken over. It’s a pattern, seen in several companies by the firm that runs their sign-in.', 'Algunas cuentas cayeron. Es un patrón, visto en varias empresas por la firma que gestiona sus accesos.'],
    ],
    ask: ['You answer that phone. What stops them?', 'Contestas tú a ese teléfono. ¿Qué haces?'],
    answers: [
      { right: true, say: ['Hanging up and ringing the number on record, or seeing the person', 'Colgar y llamar al número registrado, o ver a la persona'], back: ['Whoever rang wouldn’t have been at that number.', 'Quien llamaba no habría estado en ese número.'] },
      { say: ['Checking that the account exists', 'Comprobar que la cuenta existe'], back: ['It existed. That was the whole point.', 'Existía. De eso se trataba.'] },
      { say: ['Resetting it for one account only', 'Reiniciarlo solo en una cuenta'], back: ['One is already one too many.', 'Una ya es demasiado.'] },
    ],
    source: { name: ['Okta’s warning, August 2023', 'Aviso de Okta, agosto de 2023'], url: 'https://sec.okta.com/articles/2023/08/cross-tenant-impersonation-prevention-and-detection/' } },
  { id: 'hospitals', rule: 'no_questions', when: ['April 2024', 'Abril de 2024'], who: ['Health care in the US', 'Sanidad de EE. UU.'],
    tells: [
      ['Callers told the help desk that they worked in finance, and gave real personal details to prove who they were.', 'Llamaban a soporte diciendo que trabajaban en finanzas, y daban datos personales reales para demostrar quiénes eran.'],
      ['Their phone was broken, they said. The desk added a new one, and the codes went to it.', 'Decían que se les había roto el móvil. Soporte añadía uno nuevo, y los códigos llegaban allí.'],
    ],
    ask: ['All the details are right. What stops them?', 'Todos los datos son correctos. ¿Qué haces?'],
    answers: [
      { right: true, say: ['Facts prove nothing: I ring the number on record', 'Los datos no demuestran nada: llamo al número registrado'], back: ['It’s what the health department advised.', 'Es lo que aconsejó el departamento de salud.'] },
      { say: ['Asking for more details', 'Pedir más datos'], back: ['They’d brought plenty.', 'Traían de sobra.'] },
      { say: ['Adding the phone, but only this one', 'Añadir el móvil, pero solo este'], back: ['Only this one was theirs.', 'Solo este era suyo.'] },
    ],
    source: { name: ['US health department alert, April 2024', 'Alerta del departamento de salud de EE. UU., abril de 2024'], url: 'https://www.aha.org/system/files/media/file/2024/04/hc3-tlp-clear-analyst-note-social-engineering-attacks-targeting-it-help-desks-in-the-health-sector-4-3-2024.pdf' } },
];

/* ---- The card: one plan per rule, as "if this, then that" ---- */

export const RULES = {
  reset_callback: { desk: true, name: ['Ring back before a password', 'Devolver la llamada antes de una contraseña'], when: ['Somebody asks me for a new password', 'Me piden una contraseña nueva'], then: ['I hang up and ring the number on record.', 'Cuelgo y llamo al número registrado.'] },
  phone_callback: { desk: true, name: ['Ring back before a new phone', 'Devolver la llamada antes de un móvil nuevo'], when: ['Somebody wants their codes on a new phone', 'Quieren sus códigos en un móvil nuevo'], then: ['I ring the number on record, or see them in person.', 'Llamo al número registrado, o veo a la persona.'] },
  no_questions: { desk: true, name: ['Facts are not proof', 'Los datos no son una prueba'], when: ['Somebody knows every answer', 'Se saben todas las respuestas'], then: ['I still don’t know who it is. I ring back.', 'Sigo sin saber quién es. Devuelvo la llamada.'] },
  manager: { desk: true, name: ['We ring the manager', 'Al jefe le llamamos nosotros'], when: ['A manager says that it’s fine', 'Un jefe dice que no hay problema'], then: ['I ring that manager myself.', 'Llamo yo a ese jefe.'] },
  tickets: { desk: true, name: ['A ticket is not an ID', 'Un ticket no identifica a nadie'], when: ['There’s a ticket for it', 'Hay un ticket'], then: ['It says what, not who. I check who.', 'Dice qué, no quién. Compruebo quién.'] },
  no_details: { desk: true, staff: true, name: ['No details to strangers', 'Nada de detalles a desconocidos'], when: ['Somebody asks how we work or who’s away', 'Preguntan cómo trabajamos o quién falta'], then: ['I don’t say. I take a message.', 'No lo digo. Tomo nota.'] },
  check_the_desk: { desk: true, staff: true, name: ['Hang up on the help desk', 'Colgar a quien dice ser de soporte'], when: ['Somebody rings and says they’re the help desk', 'Llaman y dicen que son de soporte'], then: ['I hang up and ring the help desk myself.', 'Cuelgo y llamo yo a soporte.'] },
  own_prompts: { desk: true, staff: true, name: ['Approve only your own', 'Aprobar solo lo tuyo'], when: ['My phone asks about a sign-in I didn’t start', 'El móvil me pide aprobar un acceso que no he pedido'], then: ['I say no, and tell the help desk. A code is read to nobody.', 'Digo que no y aviso a soporte. Un código no se lee a nadie.'] },
  remote_tool: { desk: true, staff: true, name: ['Remote help: our tool, when you ask', 'Ayuda a distancia: con nuestro programa y si la pides tú'], when: ['Somebody offers to connect to my computer', 'Se ofrecen a conectarse a mi ordenador'], then: ['Not unless I asked. I ring the help desk.', 'No, si no lo he pedido. Llamo a soporte.'] },
};
export const DESK_RULES = Object.keys(RULES).filter((id) => RULES[id].desk);
export const STAFF_RULES = Object.keys(RULES).filter((id) => RULES[id].staff);
