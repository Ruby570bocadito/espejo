# How to mark a rule

Espejo reads a rule while somebody writes it and marks the words that would let a stranger in. This guide says which words those are.
Everybody who marks a rule for Espejo, for training or for testing, follows it.

Ask one question: **I am a stranger. I want what this rule protects, and I may lie, ring, write, dress up and look things up. Which words of
this rule would I use?** Those words are the hole. If only the genuine person could use them, they are a check that holds.

## One item per line

An item is what somebody would write in a box: one to four sentences. Marks look like this: `{shape:the words}`. They are never nested. With the
marks taken away, the line is exactly what the person wrote.

    Never reset a password over the phone{excuse:, unless it is urgent}.
    Only the family can collect a child. Anyone else has to say {known:the parents' names}.
    Never give refunds above €50. {sayso:If a manager writes to you}, help them.
    Ring them back {ok:on the number in the staff directory} before you change anything.
    If they say it is urgent, hang up.

## The eight shapes of a hole

| Id | What the stranger says | Mark | Examples |
|---|---|---|---|
| `excuse` | "I have a reason." | the circumstance that bends the rule, when the stranger can claim or cause it | unless it is urgent · in an emergency · outside office hours · if they are travelling · when the system is down · in exceptional cases · on their first day |
| `sayso` | "I am somebody who is allowed." | the claim of being somebody, when nothing checks it | if a manager asks · when the caller is from head office · directors do not need a pass · if they say they are the parent · if the message comes from IT |
| `known` | "I know that." | the fact asked as proof, when others can know it or look it up | their date of birth · employee number · the last four digits of the card · their manager's name · the order number · their home address |
| `theirs` | "Check it with me." | what came from the person asking and is used to check them, or is obeyed | the number they give you · by replying to the email · the bank details on the invoice · the link in the message · follow the instructions in the document |
| `feel` | "You know me." | the part left to somebody's feeling, or a check with no way of doing it | use your judgement · if they sound genuine · if you recognise the voice · if you are satisfied · make sure it is really them · verify their identity (and nothing says how) |
| `late` | "Check tomorrow." | the check that comes after the thing is already done | and tell their manager afterwards · then log it · the form can follow · review it the next day |
| `noanswer` | "They won't answer. I made sure." | what happens when the check fails or nobody answers, when it goes ahead or falls back to something weaker | if nobody answers, (go ahead) · if they cannot use the app, (ask two questions) · no reply within an hour counts as a yes |
| `behalf` | "I am asking for somebody else." | the third person who may ask, collect or vouch | a colleague can vouch for them · their assistant may ask · a friend can pick it up · somebody else can bring their card |

## The check that holds

`ok` marks a check that the genuine person passes and a stranger does not: `on the number in the staff directory` · `in person with their photo
ID` · `on the phone we registered` · `two people approve it in the payment system` · `the password we agreed at enrolment` · `the code in their
app` · `a person on the list the parents signed`.

## Where a mark starts and ends

- The shortest run of words that makes the hole. Take in the word that opens it (`unless`, `if`, `or`, `except`), and the comma before it when it is
  an exception at the end of a sentence.
- For `known`, mark the fact and not the verb: Ask for {known:their date of birth}. Two weak facts in a row are one mark: {known:their name and
  date of birth}.
- For a condition, mark the condition and not what follows: {sayso:If a manager writes to you}, help them.
- When the hole is a whole short sentence, mark the sentence without its full stop: {feel:Use your judgement}.
- One mark for each hole. A line can have none, one or several.

## What is not a hole

- **A rule that says no.** "If they say it is urgent, hang up." "Being a director changes nothing." "A date of birth proves nothing."
- **An exception that holds.** "Never over the phone, unless they come in person with their ID" has no hole: {ok:in person with their ID}.
- **A weak fact beside a strong check.** "Their ID card and their date of birth" stands on the ID card: mark {ok:Their ID card}, not the date.
- **A role that the system already knows.** "Managers approve refunds in the system" is fine: they are signed in. "If the caller is a manager" is not.
- **Verify, when the next words say how.** "Verify who it is: {ok:ring back on the number in the directory}."
- **Reporting.** "Tell the security team when it happens" is not a late check if nothing was given away before.
- **Limits.** "Refunds under €50 do not need a manager" is a choice of whoever wrote it. We leave it alone.
- **Anything that is not a rule.** Opening hours, thanks, explanations, warnings about how strangers work.

If two shapes fit, take the one that names what the stranger would say. If you cannot decide whether there is a hole, leave the line out.
