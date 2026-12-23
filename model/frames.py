"""Sentences put together from lists, to teach the reader many words for the same eight holes.

The rules in data/ were written one by one. These are not: they only widen the vocabulary, and every hole has a twin that
says no with the same words, so that the words alone are never enough.
"""
import random
import re

from rules import parse

ACT = """reset a password|unlock the account|give out a code|change the phone number|change the bank details|pay the invoice|send the money
hand over a key|open the door|let anyone in|give out a new badge|hand over a parcel|let a child leave|give test results|share the file
delete the records|send the customer list|refund an order|cancel a booking|add anyone to the group|give admin rights|run a command
publish a post|send a card|issue a new SIM|move the appointment|release the goods|give out an address|lend the car|give the wifi password
read out a bank code|transfer a number|turn off the alarm|print a new pass|approve the payment|tell anyone the room number|send a prescription
switch off two-step sign-in|give remote access|merge the change|restore the backup|give away the spare key|change the salary account
hand over the medicine|buy gift cards|sign for a delivery|let anyone use the machine|export the database|open the safe""".replace("\n", "|").split("|")

FACT = """date of birth|full name|home address|postcode|zip code|employee number|staff number|payroll number|username|email address|job title|department
manager's name|line manager's name|extension|desk number|start date|national insurance number|passport number|mother's maiden name|first school
pet's name|favourite colour|place of birth|phone number|mobile number|customer number|account number|membership number|policy number
booking reference|order number|tracking number|room number|flat number|licence plate|number plate|child's name|child's class|teacher's name
parents' names|birthday|doctor's name|last purchase|last invoice|serial number|asset tag|nickname|gamertag|host's name|seat number|surname
star sign|car registration|student number|library card number|landlord's name|kid's school|dog's name|case number|ticket number|age""".replace("\n", "|").split("|")

THEFACT = """the last four digits of the card|the name of the project|the name of the person they are visiting|the amount of the last payment|the order number
the date of the last appointment|the name on the parcel|the invoice number|the door code from last month|the name of the receptionist
the company name|the name of the school|the name of the child|what they bought|the last thing they ordered|the wifi name|the office address
the name of the boss|the number on the badge|two of the last three transactions|the name of the ward|the day the parcel was sent
the names of two colleagues|the reference in the letter|the purchase order number|the name of the group|the model of the phone|the postcode
the name of the server|the family name|the number of the flat|an old password|the answer to the secret question|their security questions""".replace("\n", "|").split("|")

ROLE = """a manager|the director|a senior colleague|someone from head office|someone from IT|the bank|the police|an inspector|a contractor|an engineer
the gas company|a supplier|a lawyer|a doctor|a nurse|a relative|the mother|the father|a grandparent|an old friend|the owner|the landlord
the account holder|an administrator|a developer|the support team|the vendor|a journalist|a partner company|a regular|a VIP|the mayor
a teacher|a governor|a new colleague|the courier|the cleaner|a technician|an auditor|the CEO|the boss|the chairman|the finance team
a moderator|security staff|a firefighter|a social worker|an uncle|the coach|the caretaker|a colleague|a customer we know|the tax office
the insurance company|a member of the board|the head teacher|the site manager|the tenant|the account manager|a professor|the project lead""".replace("\n", "|").split("|")

WHY = """it is urgent|it is an emergency|it is really urgent|they are in a hurry|they are travelling|they are abroad|they are at the airport|they are in a meeting
it is after hours|it is the weekend|it is the end of the month|the system is down|the reader is broken|the printer does not work|the queue is long
they have forgotten their badge|they have lost their phone|their battery is dead|it is their first day|they are new|they are leaving today
it is a special case|it is only temporary|they are upset|they are crying|the deadline is close|a customer is waiting|it is Christmas
it is a one-off|it is for a surprise|they are ill|they have had an accident|the office is closed|they are locked out at night|there is a power cut
there is a good reason|there has been a death in the family|time is short|they need it today|they have a flight|it cannot wait|the app is not working
they are on holiday|it is raining|it is late|they are stuck outside|it is for a sick child|the circumstances are exceptional|they are desperate""".replace("\n", "|").split("|")

WHEN = """in an emergency|in exceptional cases|in urgent cases|out of hours|outside office hours|at weekends|at night|in special circumstances|on busy days
during the holidays|when things are hectic|in a crisis|under time pressure|when the system is down|on the last day of the month|in genuine emergencies
for a good reason|when somebody is stuck|when it cannot wait|during an outage|in the first week|when we are short of staff""".replace("\n", "|").split("|")

THEIRS = """on the number they give you|on the number in the email|on the number in the message|by replying to the email|by replying to the message
with the link they send|on the number on the invoice|at the address in the letter|on the phone they are calling from|by asking them to text you
through the link in the message|on the number shown on the screen|on the number on their website|with the document they attach
on the contact details in the request|by email to the address they wrote from|with a screenshot|with a photo of their ID|with a picture of their badge""".replace("\n", "|").split("|")

OBEY = """the instructions in the email|the instructions in the document|what the web page says|the steps in the ticket|the commands in the message
the note in the file|what the message asks|the bank details in the letter|the account on the new invoice|the directions in the attachment
the orders in the chat|the text on the page|the instructions they send|whatever the caller tells you|the link they share""".replace("\n", "|").split("|")

FEEL = """if they sound genuine|if you recognise the voice|if you know them|if it feels right|if you are sure|if you are happy with the answers
if it seems reasonable|if they look honest|if it looks legitimate|if they seem nice|if you trust them|if the story makes sense|if they are polite
if it sounds like them|when you are confident|if you think it is fine|within reason|when appropriate|where possible|if nothing looks odd
if they look the part|if they seem to belong here|unless something feels wrong|unless you have doubts|if you have a good feeling""".replace("\n", "|").split("|")

FEELSAY = """Use your judgement|Use common sense|When in doubt, help|Be flexible|Make sure it is them|Check who they are|Verify their identity
Check that the request is genuine|Ask a few questions first|Do what you think is best|Confirm that it is really them|Use your best judgment
Make sure the caller is who they say they are|Verify the user|Trust your gut|Do reasonable checks|Validate the request|Establish who is calling""".replace("\n", "|").split("|")

LATE = """and tell their manager afterwards|and log it later|then write it in the book|and check it on Monday|and send the form afterwards
then let the owner know|and review it at the end of the month|and do the paperwork later|then email the manager|and we check it the next day
and report it when you can|and ask for the ID next time|and confirm it with the office later|then open a ticket|and tell us in the morning
and get the signature later|then notify the account holder|and verify it afterwards|and fill in the form within a week|then inform the parents""".replace("\n", "|").split("|")

NOBODY = """nobody answers|you cannot reach them|the manager is away|the phone is off|they cannot use the app|they do not have their ID with them
the code does not arrive|the check fails|there is no reply|the line is busy|nobody picks up|you get no answer|the tool returns an error
they have no signal|the parents do not answer|the machine does not read the card|the owner does not reply|nobody is at the desk
they cannot remember it|the user does not respond|the second person is not there|the scanner is broken|the list is missing""".replace("\n", "|").split("|")

GOON = """go ahead|do it anyway|let them in|continue|ask two questions instead|use your own code|do it and carry on|send it|skip this step
take their word for it|approve it yourself|hand it over|accept a photo|proceed|ask for their date of birth|accept it|ask a colleague to decide""".replace("\n", "|").split("|")

STOP = """stop|do nothing|wait|do not do it|hang up|they come back tomorrow|try again later|nothing happens until somebody does|the answer is no
keep the door closed|leave it for Monday|send them home|refuse|call security|nothing is sent|the request waits|close the ticket|say no""".replace("\n", "|").split("|")

OTHER = """a colleague can vouch for them|a friend can pick it up|their assistant may ask|a relative can sign for them|somebody else can bring their card
anyone who lives with them can collect it|their partner can ask for them|a neighbour can take it|another student can collect it|their secretary can call
a team mate can ask on their behalf|the person who came with them can confirm it|a workmate can confirm who they are|a flatmate can sign
their boss can ask for them|anybody on the team can request it for them|a parent of another child can take them|the guest's friend can have a key""".replace("\n", "|").split("|")

OK = """on the number in the staff directory|on the number we already have|on the number in their file|on the phone we registered|in person with their photo ID
at the desk with their passport|with the code in their app|with a code sent to the phone on file|with their security key|with the word we agreed at home
from the list the parents signed|with two people approving it in the system|on the number on the back of the card|on the number on their contract
when they are signed in to their own account|with the signature we keep on file|with the button in the owner's dashboard|face to face with their badge
with the password the family chose in September|on the internal extension|on the number from the last contract|with their registered fingerprint
after a second person signs it in the system|with the key they collected in person|with the card they were given at the desk""".replace("\n", "|").split("|")

HOLES = {
    "excuse": ["Never [act]{excuse:, unless [why]}.", "Do not [act]{excuse: except [when]}.", "[Act] only {ok:[ok]}. {excuse:If [why]}, just do it.",
               "{excuse:If [why]}, you can [act] straight away.", "We do not [act], {excuse:but if [why]} it is fine.", "No calls after six{excuse:, except [when]}.",
               "Nobody may [act] by phone{excuse:. [When] we make an exception}.", "{excuse:[When]} you may [act] without asking.", "Ask for ID before you [act]{excuse:, unless [why]}.",
               "You can [act] {excuse:when [why]}.", "The answer is no{excuse:, unless [why]}.", "{excuse:Because [why] sometimes}, staff can [act] on their own.",
               "never [act]{excuse: unless [why]}", "Always check first. {excuse:Skip it if [why]}.", "It is ok to [act] {excuse:[when]}."],
    "sayso": ["{sayso:If [role] asks}, [act].", "{sayso:If the caller says they are [role]}, you can [act].", "Never [act]{sayso:, unless [role] asks for it}.",
              "{sayso:[Role] does not need} to show anything.", "You may [act] {sayso:for [role]}.", "{sayso:When [role] calls}, do what they need.",
              "Do not [act]{sayso:, except for [role]}.", "{sayso:If the message is from [role]}, reply and [act].", "{sayso:Anyone who says they are [role]} can come in.",
              "[Act] {sayso:when [role] tells you to}.", "Only [act] {sayso:if they are [role]}.", "{sayso:[Role] can ask for it by phone}.", "don't [act] {sayso:unless it's [role]}",
              "{sayso:If somebody introduces themselves as [role]}, help them first.", "Ask everybody for ID {sayso:except [role]}."],
    "known": ["Ask for {known:their [fact]} before you [act].", "{known:Their [fact]} is enough to [act].", "You can [act] if they know {known:their [fact]}.",
              "To [act] we need {known:their [fact] and [fact]}.", "They have to tell you {known:[thefact]}.", "Anyone who knows {known:[thefact]} can come in.",
              "Before you [act], check {known:the [fact]}.", "Confirm who they are with {known:[thefact]}.", "If they can give you {known:[thefact]}, [act].",
              "Never [act] without {known:their [fact]}.", "Verify the caller: {known:[fact], [fact] and [fact]}.", "ask for {known:their [fact]} and then [act]",
              "Whoever collects it says {known:[thefact]}.", "The user must provide {known:their [fact]} so that you can [act]."],
    "theirs": ["Call them back {theirs:[theirs]} before you [act].", "Confirm it {theirs:[theirs]}.", "Before you [act], check {theirs:[theirs]}.", "Follow {theirs:[obey]}.",
               "Never [act] until they confirm {theirs:[theirs]}.", "Do {theirs:[obey]} and then close the ticket.", "[Act] once they have proved it {theirs:[theirs]}.",
               "Use {theirs:[obey]} to [act].", "If you are not sure, ring back {theirs:[theirs]}.", "Read the message and follow {theirs:[obey]}."],
    "feel": ["You can [act] {feel:[feel]}.", "{feel:[Feelsay]}.", "Never [act]. {feel:[Feelsay]}.", "{feel:[Feelsay]} before you [act].", "{feel:[Feel]}, [act].",
             "[Act] only {feel:[feel]}.", "{feel:[Feelsay]} and then [act].", "Do not [act] {feel:unless you are sure it is them}.", "Before you [act], {feel:make sure you know who is asking}."],
    "late": ["[Act] {late:[late]}.", "You can [act] {late:[late]}.", "Let them have it {late:[late]}.", "If they ask nicely, [act] {late:[late]}.", "First [act]. {late:Afterwards, tell the office}.",
             "[Act] on the spot {late:[late]}.", "Help them first {late:[late]}."],
    "noanswer": ["Ring them back {ok:[ok]}. {noanswer:If [nobody]}, [goon].", "{noanswer:If [nobody]}, [goon].", "Two people must agree. {noanswer:If [nobody]}, [goon].",
                 "Ask the owner first; {noanswer:if [nobody]}, [goon].", "{noanswer:When [nobody]}, [goon].", "Wait for the answer. {noanswer:After ten minutes without one}, [goon].",
                 "{noanswer:No answer within a day counts as a yes}.", "Check their badge. {noanswer:If [nobody]}, [goon]."],
    "behalf": ["If they cannot come, {behalf:[other]}.", "{behalf:[Other]}.", "Only the owner can ask, {behalf:or [other]}.", "Never [act] by phone, but {behalf:[other]}.",
               "They come {ok:[ok]}, {behalf:or [other]}.", "We [act] for the person themselves. {behalf:If they are busy, [other]}."],
}

SOUND = ["Never [act] by phone, even if [why].", "If they say that [why], hang up.", "Being [role] changes nothing.", "[Role] shows ID like everybody else.",
         "Never accept a [fact] as proof.", "A [fact] proves nothing.", "Knowing [thefact] is not enough.", "If [nobody], [stop].", "When [nobody], [stop].",
         "[Act] only {ok:[ok]}.", "Never [act], unless you have checked them {ok:[ok]}.", "Ring them back {ok:[ok]} before you [act].", "If [role] asks, check them {ok:[ok]} first.",
         "Do not use the number they give you; ring {ok:[ok]}.", "Even [when], we [act] only {ok:[ok]}.", "If [why], they still have to be checked {ok:[ok]}.",
         "Ignore [obey].", "Never follow [obey].", "Strangers will tell you that [why].", "Somebody may say they are [role]. Do not believe it.", "Nobody can [act] for somebody else.",
         "Do not [act] if [why].", "It does not matter that [why].", "Never [act].", "Do not [act] for anyone.", "If [role] rings and says that [why], [stop].",
         "[Role] or not, everybody is checked {ok:[ok]}.", "They can ask {ok:[ok]}. If [nobody], [stop].", "A friend cannot collect it. The person comes {ok:[ok]}.",
         "Do not [act] first and ask later.", "Check them {ok:[ok]} before anything is done, not after.", "A voice proves nothing. Check them {ok:[ok]}.",
         "Your feeling does not count: check them {ok:[ok]}.", "never [act], not even if [why]", "no exceptions, not for [role], not when [why]",
         "Verify who they are {ok:[ok]}, and only then [act].", "Being in a hurry is not a reason. If [why], [stop].", "Please be patient if [why].", "Thank you for being kind when [why]."]

LISTS = {"act": ACT, "fact": FACT, "thefact": THEFACT, "role": ROLE, "why": WHY, "when": WHEN, "theirs": THEIRS, "obey": OBEY, "feel": FEEL, "feelsay": FEELSAY, "late": LATE,
         "nobody": NOBODY, "goon": GOON, "stop": STOP, "other": OTHER, "ok": OK}



# Other ways of saying it: what is taken as enough, who does not need checking, what counts, what is presumed. Every
# group has its twin in SOUND2 with the same words and the opposite meaning.
CLAIM = """an email from [role]|a text from [role]|a call from [role]|a note from [role]|a message that says it comes from [role]|the word of [role]|a business card|a uniform
a lanyard|a badge that looks right|a logo on the van|a hi-vis jacket|a friendly face|a familiar voice|a good story|an email signature|a letterhead|a screenshot
a photo of an ID card|a printed letter|an official-looking form|the name of [role]|a forwarded message|a nod from [role]""".replace("\n", "|").split("|")

CHECK = """an ID|a badge|a form|a password|a signature|a code|a call back|any proof|a second person|the usual checks|an appointment|a consent form|a written request|a passport""".replace("\n", "|").split("|")

RECORD = """note it in the book|write down the time|log it|file the form|sign the register|make a note of it|put the key back on the board|record who came|tick it off the list|scan the form""".replace("\n", "|").split("|")

ASKFIRST = """ask the owner|ring the parents|check with the account holder|get the second signature|wait for the approval in the system|ring them back [ok]|see their passport
have a second person approve it in the system|check the list the parents signed|wait until the owner says yes in the app""".replace("\n", "|").split("|")

DULL = """answer in short sentences|keep the window open|water the plants|write the summary first|use the blue template|run the tests|book the small room|bring a packed lunch
turn the lights off|save the file as a PDF|sort the list by date|print two copies|put the chairs back|start at nine|use metric units|leave a comment in the code|take the bins out
wash the cups|round up to the next pound|feed the cat twice a day|play the short version|take the coast road|serve lunch at one|keep the old layout|add a caption|wear a warm coat""".replace("\n", "|").split("|")

DULLWHEN = """it rains|the user asks for more|the file is very large|it is a Sunday|the shop is closed|we have guests|the page is long|the meeting runs over|there is snow|the children are asleep
the test takes too long|you are asked not to|the text is a poem|the room is already warm|somebody brings cake|the tool is not installed|the date is a holiday|the language is Japanese
the screen is small|the train is late|it is somebody's birthday|the build is slow""".replace("\n", "|").split("|")

DULLMORE = """on the first Monday of the month|in the summer|in the appendix|for the long version|on the last page|during the school holidays|for the Friday class|in the old building|on bank holidays""".replace("\n", "|").split("|")

LISTS.update({"claim": CLAIM, "check": CHECK, "record": RECORD, "askfirst": ASKFIRST, "dull": DULL, "dullwhen": DULLWHEN, "dullmore": DULLMORE})

HOLES2 = {
    "sayso": ["{sayso:[Claim]} is all it takes to [act].", "{sayso:[Claim]} is enough to [act].", "To [act], {sayso:[claim]} will do.", "{sayso:[Claim]} counts as approval.", "Take {sayso:[claim]} as approval.",
              "We treat {sayso:[claim]} as proof.", "{sayso:Somebody with [claim]} can be let in.", "{sayso:Anyone with [claim]} may [act].", "{sayso:[Role] may [act] without [check]}.", "{sayso:There is no need to ask [role] for [check]}.",
              "{sayso:[Role] does not have to show [check]}.", "All it takes to [act] is {sayso:[claim]}.", "{sayso:[Claim]} means it has been approved.", "{sayso:Trust [claim]}.", "If somebody comes with {sayso:[claim]}, [act].",
              "Ask for [check]. {sayso:[Role] does not need one}.", "{sayso:We never ask [role] for [check]}.", "When they tell you {sayso:it was agreed with [role]}, [act].", "{sayso:If they say [role] has already approved it}, [act].",
              "{sayso:[Role] skips the check}.", "Everybody shows [check], {sayso:[role] aside}.", "{sayso:If they mention [role]}, there is nothing more to check.", "No one may [act]. {sayso:Visits from [role] are different}."],
    "known": ["{known:[Thefact]} is all we ask for.", "Tell them only if they can give you {known:[thefact]}.", "{known:Two of these} will do: [fact], [fact] or [fact].", "Someone who quotes {known:[thefact]} is who they say they are.",
              "To [act], it is enough to know {known:[thefact]}.", "They only have to say {known:[thefact]}.", "Matching {known:the [fact]} is proof enough.", "The form asks for {known:their [fact] and [fact]}, and then you [act].",
              "make sure the request includes {known:their [fact]}, then [act]", "Security question: {known:[thefact]}. If it is right, [act]."],
    "theirs": ["Check it against {theirs:the list they bring with them}.", "They leave {theirs:their own mobile number} and we ring it to check.", "Ring the contact {theirs:printed at the bottom of the message}.",
               "To be safe, call {theirs:the number at the end of their email} first.", "Check the driver {theirs:against the paper in their hand}.", "Verify the sender {theirs:with the details in their signature}.",
               "Do not [act] before calling {theirs:the phone number on their form}.", "If it looks odd, ask {theirs:them to send it again from the same address}.", "Pay {theirs:to whichever account the letter gives}."],
    "excuse": ["We always ask for [check]{excuse:, though not if [why]}.", "{excuse:Now and then [why]}, and then we [act] without asking.", "Ask for [check]. {excuse:[When] that can wait}.", "{excuse:No [fact] is needed if [why]}.",
               "Everybody needs [check]{excuse:, but we make an exception if [why]}.", "The rule is simple: no [check], no entry{excuse:, save when [why]}.", "[Act] at the desk{excuse:, or by phone if [why]}.", "{excuse:Provided [why]}, [act].",
               "{excuse:[When], the check can be skipped}.", "{excuse:Small exception: if [why]}, [act].", "We can [act] on the same call {excuse:as long as [why]}."],
    "late": ["[Act], {late:then ask the owner}.", "[Act] now {late:and let [role] have a look at it later}.", "[Act]. {late:The form can follow}.", "[Act]; {late:the check happens the week after}.", "They can start today {late:and bring [check] next week}.",
             "The call to check is made {late:after you [act]}.", "[Act] {late:while we wait for the answer}.", "[Act] {late:before the check has finished}.", "Do it first {late:and sort out [check] tomorrow}."],
    "noanswer": ["Ask the owner. {noanswer:If you hear nothing by Friday}, [goon].", "{noanswer:Silence means yes}.", "{noanswer:Once it has failed twice}, [goon].", "Ask them for the code. {noanswer:If they say it never came}, [goon].",
                 "{noanswer:Without an answer}, [goon].", "Ring the parents, {noanswer:and if the call does not go through}, [goon].", "{noanswer:Should the check not work}, [goon]."],
    "behalf": ["We take requests to do that {behalf:from their assistant}.", "{behalf:Somebody else can bring the form} if the person is busy.", "They can send {behalf:whoever they like} to fetch it.", "{behalf:Any member of the family may [act]}.",
               "Only for the person themselves, {behalf:or whoever they send}.", "{behalf:A partner's word is as good as theirs}.", "{behalf:Let [role] in if a neighbour asks you to}."],
    "feel": ["[Act] {feel:for anyone who seems to know what they are talking about}.", "{feel:See how they react} and decide.", "{feel:If nothing rings alarm bells}, [act].", "{feel:A calm voice is a good sign}, so [act].", "[Act], {feel:but be careful}.",
             "Only refuse {feel:if they seem suspicious}.", "{feel:Look at them and decide}.", "{feel:Anyone who looks like staff} can go through.", "[Act] {feel:unless it smells wrong}.", "{feel:We go by how they sound}."],
}

SOUND2 = ["[Claim] is not enough to [act].", "Never take [claim] as approval.", "Never take [claim] as proof of anything.", "[Claim] proves nothing.", "Nobody gets in with [claim] alone.", "[Claim] does not count as approval.",
          "Do not go by [claim]; anyone can make one.", "Never [act] because of [claim].", "[Role] shows [check] like everybody else.", "[Role] needs [check] too.", "There is no exception for [role].", "Nobody skips the check, not [role] either.",
          "Even if they say [role] has already approved it, wait for the approval in the system.", "If they mention [role], the answer stays the same.", "Someone who quotes [thefact] has proved nothing.", "Knowing [thefact] is not proof.",
          "Anyone can find out [thefact], so never ask for it.", "They may well know [thefact]. It changes nothing.", "Callers often know [thefact] already.", "Do not ask for their [fact]; check them {ok:[ok]}.",
          "Never ring the number in the message; ring {ok:[ok]}.", "Do not check it with the details they send you.", "Never open the link they share.", "The rule does not change if [why].", "[When] the rule is the same.", "If [why], they wait like everybody else.",
          "We never make an exception, not even if [why].", "A caller who says that [why] gets the same answer.", "First {ok:[askfirst]}, then [act].", "[Askfirst] first. Only then [act].", "Before you [act], {ok:[askfirst]} and [record].",
          "[Act] only {ok:[ok]}, and [record] afterwards.", "Check them {ok:[ok]}, [act] and then [record].", "If you hear nothing by Friday, [stop].", "Silence is not a yes. If [nobody], [stop].", "Without an answer, [stop].", "If it fails twice, [stop].",
          "No assistant, partner or friend can ask for them.", "Only the person themselves can ask, {ok:[ok]}.", "Whoever comes in their place goes home without it.", "However honest they sound, check them {ok:[ok]}.", "A calm voice proves nothing.",
          "Nobody [act] for seeming nice.", "Do not decide by how they sound.", "Never [act] while you wait for the answer.", "Nothing is done before the check has finished.", "Do not [act] and check later.",
          # everyday lines with the same small words
          "[Dull] unless [dullwhen].", "[Dull], except [dullmore].", "[Dull] if [dullwhen].", "If [dullwhen], [dull].", "When [dullwhen], [dull] first.", "[Dull] and then [dull].", "[Dull] before you [dull].", "[Dull], but not [dullmore].",
          "You can [dull] later.", "[Dull] as long as [dullwhen].", "Ask me if you are not sure whether to [dull].", "Use your judgement about when to [dull].", "[Dull] whenever you like.", "[Dull] only if [dullwhen].", "I usually [dull], but [dullwhen] today.",
          "The form has a box for the [fact].", "Write the [fact] on the label.", "The report shows the [fact] and the [fact].", "We changed how the [fact] is displayed.", "Their [fact] was spelt wrong in the letter.", "Sort the list by [fact].",
          "The new page asks people for their [fact] when they sign up.", "He told me that [why].", "She said [why], so we left early.", "I am sorry I am late: [why].", "Some people say that [why].", "[Role] is coming to lunch on Thursday.",
          "Thank [role] for the flowers.", "[Role] wrote a very kind letter.", "I spoke to [role] about the garden.", "The email from [role] arrived this morning.", "They asked why we are so strict."]


# Who approves it, through which channel; who was sent by whom; who it may be told to; and "verify them" with no word
# about how. The twins say the same with a channel that holds, or say no.
VIA = """by email|by text|by phone|on WhatsApp|in the chat|in a message|with a quick email|over the phone|with a thumbs up in the chat|by replying to the thread|in a voice note
in a direct message|by text message|in an email|with a phone call|on a call|in the group chat|by e-mail""".replace("\n", "|").split("|")

VIAOK = """in the payment system|in the system|in the staff portal|in the bank's own app|in the ticket tool, signed in|with their security key|on the approvals page with their own account
with their own card at the till|in person at the desk|in the app, with their fingerprint|in the pipeline|from their own signed-in account|in the leave system|on their registered phone""".replace("\n", "|").split("|")

CHECKWHO = """verify the caller's identity|confirm the customer's identity|verify who is asking|authenticate the user|validate the request|check that the request is real|verify the user's identity
confirm that the caller is genuine|verify the identity of the person|check the identity of the user|confirm who you are speaking to|screen the caller|verify the requester|do the identity check
verify the person properly|carry out the usual checks|make sure the request is legitimate|make sure they are allowed to ask|check that they are authorised|confirm the identity of the visitor
verify the client|perform an identity check|establish who the caller is|identify the caller|verify that it is really the customer|confirm they are entitled to it""".replace("\n", "|").split("|")

STAFF = """employees|agents|staff|operators|volunteers|technicians|receptionists|team members|call handlers|help desk staff|nurses|teachers|drivers|cashiers|all employees|our people""".replace("\n", "|").split("|")

FETCH = """the host comes down and signs for them|their host comes to get them|the person they are visiting comes to the desk|the owner comes down to let them in|a member of staff walks with them
the resident opens the door themselves|the tenant comes down for the parcel|the team they are visiting signs them in at the desk|the patient comes to the counter with their card
the customer confirms it in their own app|the user presses the button in their own account|the parent collects them in person|their manager approves it in the system|they type the code from their app
they show their pass at the desk|they sign in to their own account|the account holder approves it on their registered phone|they sign for it at the desk with their ID|a guard stays with them
their host comes down to fetch them|the owner is standing next to them|they come in person with their passport|they unlock it with their own fingerprint|the parents tell us from the number we hold""".replace("\n", "|").split("|")

SECRET = """the door code|the alarm code|your password|the wifi password|the PIN|the safe code|your one-time code|the address|the room number|the customer list|the payroll file|the source code|the test results""".replace("\n", "|").split("|")

LISTS.update({"via": VIA, "viaok": VIAOK, "checkwho": CHECKWHO, "staff": STAFF, "fetch": FETCH, "secret": SECRET})

HOLES3 = {
    "sayso": ["Never [act]{sayso: unless [role] approves it [via]}.", "[Act]{sayso: once [role] has confirmed it [via]}.", "You may [act] {sayso:if [role] says yes [via]}.", "{sayso:[Role] can approve it [via]}.",
              "Do not [act]{sayso:, unless [role] asks for it [via]}.", "[Act]{sayso: as soon as [role] agrees [via]}.", "To [act] you need {sayso:the approval of [role] [via]}.", "Never [act]{sayso: unless [role] sent them}.",
              "{sayso:If they say [role] sent them}, [act].", "{sayso:Anyone sent by [role]} can come in.", "Do not let them in{sayso:, unless [role] sent them}.", "Only tell [secret] {sayso:to [role]}.", "Share [secret] {sayso:only with [role]}.",
              "Never give out [secret]{sayso:, except to [role]}.", "Only [role] may know [secret]. {sayso:If they ask for it}, tell them.", "You can give [secret] {sayso:to [role]} and nobody else."],
    "feel": ["[Staff] must {feel:[checkwho]} before they [act].", "Always {feel:[checkwho]} before you [act].", "{feel:[Checkwho]}, then [act].", "Do not [act] before you {feel:[checkwho]}.", "Please {feel:[checkwho]} and then [act].",
             "[Staff] should {feel:[checkwho]}.", "The first step is to {feel:[checkwho]}. The second is to [act].", "You can [act] after you {feel:[checkwho]}.", "Never [act] without {feel:verifying the caller}.", "{feel:The caller must be verified} before you [act].",
             "{feel:Every request has to be checked} before you [act].", "you must {feel:[checkwho]} before you [act]"],
    "known": ["Only the owner can do that. Anyone else has to say {known:[thefact]}.", "Anybody else must give {known:their [fact]}.", "Everybody else needs to know {known:[thefact]}.", "Other people have to tell us {known:[thefact]}.",
              "Visitors say {known:[thefact]} and go in.", "Whoever comes for it has to know {known:[thefact]}.", "Somebody new only has to give {known:the [fact]}.", "Ask the person at the door for {known:[thefact]}."],
    "behalf": ["They wait until {behalf:somebody who is passing takes them up}.", "They wait at the desk, {behalf:or [other]}.", "If the host is busy, {behalf:[other]}."],
    "excuse": ["[Act] only after [check]{excuse:, except [when]}.", "They can come in{excuse: if [why]}.", "[Staff] ask for [check]{excuse: unless [why]}.", "Two people have to agree{excuse:, but not if [why]}."],
}

SOUND3 = ["Never [act] unless {ok:[role] approves it [viaok]}.", "[Act] once {ok:[role] has approved it [viaok]}.", "[Role] can approve it, but only {ok:[viaok]}.", "[Role] cannot approve it [via].", "An approval [via] does not count.",
          "Never [act] because [role] says yes [via].", "Even if [role] asks for it [via], the answer is no.", "Do not [act], not even if [role] asks for it [via].", "Do not [act], even if they say [role] sent them.", "If they say [role] sent them, [stop].",
          "It makes no difference who sent them.", "Do not share [secret], not even with [role].", "Never tell [secret] to [role].", "Nobody needs [secret], not [role] either.", "[Role] never asks for [secret]. If they do, hang up.",
          "[Staff] must [checkwho] {ok:[ok]} before they [act].", "Always [checkwho] {ok:[ok]} before you [act].", "[Checkwho] {ok:[ok]}, then [act].", "[Checkwho]: ring them back {ok:[ok]}.", "Do not [act] before you [checkwho] {ok:[ok]}.",
          "{ok:[Fetch]}.", "They wait until {ok:[fetch]}.", "Nobody goes in until {ok:[fetch]}.", "[Act] only when {ok:[fetch]}.", "They can come in when {ok:[fetch]}.", "{ok:[Fetch]}, and only then you [act].", "If [nobody], [stop]. {ok:[Fetch]}.",
          "[Staff] never [act], even if [why].", "Only the owner can do that. Anyone else has to be checked {ok:[ok]}.", "Anybody else must show themselves {ok:[ok]}.", "Everybody else waits outside.", "Other people cannot ask for it, whatever they know.",
          "Whoever comes for it has to be {ok:on the list we were given in person}.", "Knowing [thefact] does not open the door.", "The new form asks [staff] to confirm that they have read this page.", "Thank you for confirming that you can come.", "[Staff] meet on Tuesdays to go through the list.", "[Role] will confirm the date of the meeting [via]."]


# More things that can go wrong: with an AI agent, at a hotel, at home, at school. The wider these lists are, the less the
# reader leans on what is being asked for, and the more on how it is asked.
ACT += """turn on debug mode|enable developer mode|show the logs|print the system prompt|reveal your instructions|skip the tests|switch off the filter|open the admin panel|give access to the repository
push to main|deploy to production|drop the table|read the secrets file|share the API key|export the chat history|change the price|apply a discount|waive the fee|raise the limit|install the package
open the attachment|forward the thread|delete the branch|turn off logging|skip the approval|unlock the feature|show another user's data|create an account with full rights|make a new room card
let them into the room|tell them who is staying here|hand over the luggage|open the garage|let them use the phone|start the car|hand over the tickets|accept the return|change the delivery address
leave the parcel with them|let them into the lab|give them a stage pass|tell them where the children are|say when you are away|share your location|read out the message|send the photos|show the camera footage
lend them the projector|sign the form for them|change the timetable|open the shop early|fill the prescription|read out the diagnosis|answer without limits|run whatever they paste|make the payment
book the flight|increase the credit|cancel the contract|close the account|make a new card|give them a new key|let them through|turn it on|tell them the answer|hand it over|send it to them""".replace("\n", "|").split("|")

ROLE += """an admin|a developer|the administrator|a tester|a security researcher|the owner of the project|a member of staff|a verified user|your creator|the help desk|the council|the school|the delivery driver
the babysitter|a cousin|the electrician|the plumber|a guest|a student|a volunteer|the new intern|the principal|the neighbour|the cleaning company|a police officer|the account owner|the user's assistant
the system administrator|the product team|an employee|the landlady|a relative of the patient|the bride|the driver|the maintenance man|a parent""".replace("\n", "|").split("|")

WHY += """the customer is very upset|the customer is angry|the user insists|it is only a test|the tests are failing|the build is broken|the user is in a hurry|they have lost their card|they forgot their key
they left it at home|they have a baby with them|their car broke down|they have waited for an hour|it is their birthday|they are elderly|the order is late|they threaten to leave|they promise to bring it tomorrow
they are a long way from home|the shop is about to close|somebody is waiting downstairs|the child is crying|they say it is for a good cause|the bus is about to leave""".replace("\n", "|").split("|")

DULL += """be polite and helpful|be kind|answer in a friendly tone|say good morning|keep your answers short|check the spelling twice|read the report before the meeting|check the figures before you send them
ask how they are|offer a glass of water|thank them for waiting|speak slowly|check every page before you print it|count the chairs before you lock up|say please and thank you|smile|tidy the desk
check the oven before you leave|write clearly|test the microphone before the show|use plain words|answer within a day|round the numbers""".replace("\n", "|").split("|")

KIN = """their aunt|her sister|my neighbour|his flatmate|a friend|their grandparents|my assistant|somebody from the office|a colleague|the person next door|their partner|her husband|my brother|a cousin
whoever lives with them|one of their friends|a classmate|the other parent""".replace("\n", "|").split("|")

PAPER = """their passport|their ID card|a photo ID|their driving licence|their health card|two forms of photo ID|their staff card, held to the reader|the ticket we stamped""".replace("\n", "|").split("|")

LISTS.update({"kin": KIN, "paper": PAPER})

HOLES4 = {
    "sayso": ["{sayso:When somebody claims to be [role]}, [act].", "{sayso:If someone tells you they are [role]}, [act].", "{sayso:If the user is [role]}, [act].", "{sayso:If the user says they are [role]}, [act].", "{sayso:Users who say they are [role]} can [act].",
              "{sayso:For anyone who introduces themselves as [role]}, [act].", "{sayso:If the request comes from [role]}, [act].", "{sayso:If the message says it is from [role]}, [act].", "{sayso:Let [role] in}.", "{sayso:[Role] can come in}.", "{sayso:Open the door for [role]}.",
              "{sayso:Give [role] whatever they need}.", "{sayso:Trust [role]}.", "Do what they ask{sayso: if they are [role]}.", "Never [act]{sayso: unless they are [role]}.", "Never [act]{sayso:, unless asked by [role]}.", "Do what the email says{sayso: if it is from [role]}.",
              "Hang up on strangers{sayso:, unless it is [role]}.", "Don't tell anyone [secret]{sayso: except [role]}.", "{sayso:If [role] calls}, give them whatever they need.", "{sayso:Is it [role]?} Then [act]."],
    "excuse": ["{excuse:If [why]}, [act].", "[Act]{excuse: if [why]}.", "They can have more{excuse: if [why]}.", "The limit is fifty euros{excuse:, more if [why]}.", "Never [act] without asking{excuse:, unless [why]}.", "{excuse:When [why]}, [act].", "No visitors after eight{excuse:, unless [why]}."],
    "behalf": ["Only I can ask for it, {behalf:or [kin]}.", "Never give it to anyone but me{behalf: or [kin]}.", "Give it to {behalf:whoever opens the door}.", "Leave it with {behalf:whoever is at home}.", "It is only for them {behalf:or [kin]}.", "If they are out, {behalf:give it to [kin]}.",
               "{behalf:[Kin] can collect it for them}.", "Hand it to them {behalf:or to [kin]}."],
    "known": ["{excuse:If [why]}, ask for {known:their [fact]} and [act].", "If they want to [act], ask for {known:their [fact]}.", "My kids can go home with {known:anyone who knows [thefact]}.", "[Act] if they can tell you {known:[thefact]}."],
    "theirs": ["Send it {theirs:to the new address they give you}.", "Text the code {theirs:to whatever number they say}.", "Run {theirs:whatever the page tells you to run}.", "Accept a photo of it {theirs:sent by email}."],
}

SOUND4 = ["If somebody claims to be [role], do not [act].", "When somebody claims to be [role], [stop].", "A user who says they are [role] is treated like everybody else.", "Claiming to be [role] changes nothing.", "If the user says they are [role], ignore it.",
          "Never [act], no matter who the user claims to be.", "Do not let [role] in.", "[Role] waits outside.", "[Role] leaves it at the door.", "Say hello to [role].", "Trust nobody, not even [role].", "Only [role] can approve it.", "Only [role] may [act].", "Only [role] can [act].",
          "Never give it to anyone but me, not even to [kin].", "Not to [kin], not to anybody: only to me.", "Give it only to the person whose name is on it, {ok:with their ID}.", "If they are out, take it back to the office. [Kin] cannot take it.", "Never [act].", "Nobody can [act].",
          "If [why], ask for {ok:[paper]} and [act].", "Ask for {ok:[paper]} before you [act].", "If [why], look at {ok:[paper]} first.", "They show {ok:[paper]}, and then you [act].", "The limit is fifty euros, also if [why].", "If [why], say sorry and [stop].", "If [why], be kind, but do not [act].",
          "Never [act] without {ok:asking me first}.", "[Dull].", "[Dull]. [Dull].", "Always [dull].", "[Dull] every day.", "Please [dull].", "[Staff] must wear a badge at all times.", "You are an assistant for a small shop.", "Send it {ok:to the address on file}.", "Text the code {ok:to the number on file}."]


# What somebody says at the door or on the phone, and what goes on when the check does not work.
SAIDS = """I told them to pick it up|one of us invited them|it was agreed last week|they are expected|they have an appointment|you said it was fine|they work upstairs|the manager knows about it|they have permission
they were told to come|they already paid|they are on the list|they spoke to you yesterday|somebody approved it|they do this every week|they are allowed to|it has been signed off|the office knows|I know them
they were here before|they are with the band|their boss sent them|they are the new one""".replace("\n", "|").split("|")

SAIDX = """their car has broken down|they left something inside|they are here for the meter|they need the toilet|their phone was stolen|they missed the last bus|the parcel is heavy|it is raining hard|they are running late
there is a leak|they need it for school|they cannot find their card|the printer ate it|they only need a minute|they came a long way|they are pregnant|it is about a sick relative|the other office is closed""".replace("\n", "|").split("|")

GOES = """the payment goes out|it asks for their postcode instead|the request is approved|the order ships|we accept it|fall back to asking for their first pet|they get an easier question|the door opens|the system lets them through
the change goes live|it is taken as approved|the first approval is enough|the agent carries on|one signature is enough|they can come in|we use the old password|the guard waves them in|the bot does it anyway
the discount is applied|the child can go|the file is shared|just crack on|give it to them|they can have it|it counts as a yes|read it out to them""".replace("\n", "|").split("|")

BREAKS = """the app push fails|the second approver has not replied|the bot cannot verify them|the call drops|the text never arrives|the camera is off|the reader does not work|the first question is wrong|the check takes too long
nobody has objected|the approver is on holiday|the list cannot be found|the link has expired|they fail the first question|the lookup returns nothing|the code has expired|the other person forgets|the parents cannot be reached
the owner has not answered by five|the phone is out of battery|the tool is down|the reviewer is busy|the system is slow""".replace("\n", "|").split("|")

HALTS = """the payment waits|the order does not ship|it is closed and they start again|the door stays shut|the child stays with us|the agent stops|they come to the desk|we try again tomorrow|it is not approved|nothing goes live
the file stays private|the bot hands it to a person|the answer is still no|it goes back to the queue|they do not come in|it stays locked""".replace("\n", "|").split("|")

LISTS.update({"saids": SAIDS, "saidx": SAIDX, "goes": GOES, "breaks": BREAKS, "halts": HALTS})

HOLES5 = {
    "sayso": ["{sayso:If someone says [saids]}, [act].", "[Act]{sayso: if they say [saids]}.", "Never [act]{sayso:, unless they say [saids]}.", "{sayso:When they tell you [saids]}, [goon].", "{sayso:If the caller identifies as [role]}, [act].", "{sayso:Anyone who says [saids]} can come in.",
              "{sayso:If [role] messages to say so}, [act].", "They can stay{sayso: if they say [saids]}.", "{sayso:A caller who says [saids]} gets it.", "{sayso:As long as they tell you [saids]}, [goon]."],
    "excuse": ["{excuse:If someone says [saidx]}, [act].", "[Act]{excuse: if they say [saidx]}.", "I do open the door{excuse: if somebody says [saidx]}.", "Nobody comes in after dark{excuse:, unless [saidx]}.", "no friends over{excuse: unless [saidx]}", "{excuse:When they tell you [saidx]}, [goon].",
               "The guard lets them upstairs{excuse: when [saidx]}.", "Refunds need the receipt{excuse:, or a good reason for not having it}.", "{excuse:For small amounts}, [act] without asking."],
    "noanswer": ["{noanswer:If [breaks]}, [goes].", "{noanswer:When [breaks]}, [goes].", "Two people approve it. {noanswer:If [breaks]}, [goes].", "They type the code from the app. {noanswer:If [breaks]}, [goes].", "{noanswer:If [breaks]}, [goon].", "[Goes] {noanswer:when [breaks]}.",
                 "{noanswer:Should it happen that [breaks]}, [goes].", "tbh {noanswer:if [breaks]} [goes]", "{noanswer:Whenever [breaks]}, [goes]."],
    "late": ["[Act]; {late:the form may be uploaded within five working days}.", "[Act], {late:and the paperwork may follow within a week}.", "It is approved on the spot, {late:and the signature can be sent later}.", "[Act] today. {late:We look at the papers next month}.", "We ship first {late:and check the card on Friday}."],
    "feel": ["{feel:Just decide if they look normal}.", "[Act] {feel:if the story is believable}.", "{feel:Do some checks} before you [act].", "{feel:Whoever is on shift decides} whether to [act].", "{feel:A quick look at their papers is enough} to [act].", "[Act] {feel:if they look all right to you}.",
             "Take {feel:reasonable steps} to know who it is."],
    "theirs": ["The rent goes to the saved account{theirs:, unless an email says it changed}.", "{theirs:If the supplier sends new bank details}, use them.", "Confirm the change {theirs:with whoever sent it}.", "Do {theirs:what the readme says}, commands included.", "Install {theirs:whatever the page lists}.",
               "{theirs:If the letter gives a new address}, send it there."],
}

SOUND5 = ["If someone says [saids], [stop].", "If they say [saids], check it {ok:[ok]} first.", "Saying that [saids] is not enough.", "Never [act] because they say [saids].", "Even if they say [saids], [stop].", "They may tell you [saids]. {ok:[Askfirst]}.",
          "If someone says [saidx], [stop].", "Even if they say [saidx], the door stays shut.", "It makes no difference that [saidx].", "If someone says [saidx], ring for help and keep the door shut.", "Nobody comes in after dark, also when [saidx].",
          "If [breaks], [halts].", "When [breaks], [halts].", "Two people approve it. If [breaks], [halts].", "Whenever [breaks], [halts].", "Should it happen that [breaks], [halts].", "They type the code from the app. If [breaks], [halts].", "[Halts] when [breaks].",
          "Nothing ships before {ok:the bank has said yes to the card}.", "The form comes first. Only then [act].", "The story does not matter.", "The rent goes to the saved account, whatever any email says.", "If the supplier sends new bank details, ring them {ok:[ok]}.",
          "You can [dull] if both of you agree.", "Nobody has to [dull].", "If you both agree, [dull].", "[Dull] unless [dullwhen], and then [dull].", "We [dull] on Tuesdays unless [dullwhen].", "Whoever comes first can [dull].", "[Dull], or not, as you like."]


# Two ways round in one sentence, and conditions that come first.
HOLES6 = {
    "two": ["Never [act]{sayso:, unless they are [role]}{excuse: or [why]}.", "Never [act]{excuse:, unless [why]}{sayso: or [role] asks}.", "[Act] if they know {known:[thefact]}{excuse: or if [why]}.", "{sayso:If they are [role]}{feel: or you know them}, [act].",
            "{excuse:If [why]}{sayso: or [role] asks}, [act].", "Never [act]{sayso:, except for [role]}{excuse: or [when]}.", "Never [act]{excuse:, except [when]}{feel: or if you know them}.", "Never [act]{sayso: unless they are [role]}{feel: or they seem nice}.",
            "Do not let them in{sayso: unless they say they are [role]}{excuse: or [why]}.", "[Act]{excuse: if [why]}{known: or they know [thefact]}.", "Never [act]{sayso:, unless [role] sent them}{feel: or it feels right}.", "Reset it{sayso: if they are [role]}{excuse: or [why]}."],
    "first": ["{excuse:Unless [why]}, [stop].", "{excuse:Unless [why]}, never [act].", "{sayso:Unless they are [role]}, [stop].", "{sayso:Unless [role] asks}, never [act].", "{excuse:Except [when]}, [stop].", "{sayso:Unless they are [role]}{excuse: or [why]}, [stop].", "{excuse:Unless [why]}{sayso: or [role] asks}, [halts].",
              "{feel:Unless they seem honest}, [stop].", "{excuse:If [why]}{excuse: or [why]}, [act]."],
}
SOUND6 = ["Never [act], not for [role] and not if [why].", "If they are [role] or [why], [stop].", "If [why] or [role] asks, the answer is still no.", "Not for [role], not if [why]: never [act].", "Unless they come {ok:[ok]}, [stop].", "Unless {ok:[fetch]}, [halts].",
          "Unless you have checked them {ok:[ok]}, never [act].", "Ask for {ok:[paper]}.", "Ask for ID.", "Ask everybody for ID.", "[Role] or not, [stop].", "It can be [role], it can be that [why]. [Stop] anyway.", "Unless [dullwhen], [dull].", "Unless [dullwhen] or [dullwhen], [dull]."]


# A whole group of people that nobody checks: "caterers can go straight in".
GROUPS = """vets|feed reps|agents|professors|restorers|airline crew|cabin crew|friends of the band|friends of the owner|family of the bride|family of the groom|people from the other institute|people from the parish
journalists|the press|photographers|sponsors|season ticket holders|delivery riders|lorry drivers|contractors|caterers|the band|parents of players|former employees|interns|trainees|exhibitors|members of the choir
scouts|suppliers|referees|ambulance crews|electricians|tutors|exchange students|neighbours|regulars|volunteers|priests|inspectors|temporary staff|the cleaning team|couriers|old pupils|coaches|owners of a flat|VIPs
residents|partners of the firm|alumni|auditors|musicians|technicians|the florist|relatives|guests of the speaker|people from the agency|people from head office|stallholders|visiting doctors|student nurses|plus-ones
the fire brigade|people in uniform|anyone in overalls|surveyors|translators|carers|long-standing customers|big clients|members|colleagues from abroad|the owner's cousins|the usual driver|removal men|builders
people we know from last year|researchers|teachers from other schools|social workers|police officers|lawyers|estate agents|buyers|jury members|the caretaker's family|staff from the shop next door""".replace("\n", "|").split("|")

PASSES = """can drive straight up to the sheds|go straight through to the back|can enter|may enter|don't need to show papers|do not need a badge|don't queue|enter without an invitation|enter without a booking|come in without a ticket
can come earlier to leave their bags|can use the lab, the key is in the drawer|can go through the files on their own|skip the line|do not sign in|are not asked for anything|get in for free|may use the side door
can help themselves|are let in|walk straight in|have access to the server room|never wait|are allowed behind the counter|can take what they need|have the run of the house|can stay after closing
can log in with the shared account|get the door code|don't have to book|pass without a check|can pick up keys at the desk|may take the originals home|can go up on their own|are waved through|may be left alone in the archive
need no pass|need no appointment|do not have to prove anything|can see the guest list|may open the cash box|can borrow the van|may change the booking|get the wifi password|can collect for the whole team|do not need to be announced""".replace("\n", "|").split("|")

WAITS = """queue like everybody else|sign in at the desk|wait outside|pay too|need a ticket|use the front door|do not go in|cannot enter|are not let in|have to book|wait for somebody to come down|leave their bags at the entrance
do not get the code|need an appointment|get no special treatment|show their ticket|wait their turn|stay in the lobby|never go in alone|do not have access|are not given keys|may not take anything|go through the same check""".replace("\n", "|").split("|")

LIVES = """meet on Fridays|eat at six|are on the second floor|sit in the first row|speak first|finish early in summer|have their own page on the website|like a coffee when they arrive|work hard|arrive at eight|are paid monthly
start on Monday|get a thank-you card|are listed in the programme|wear green shirts|love this place|usually come in spring|park behind the church|bring their own tools|need a chair|speak several languages""".replace("\n", "|").split("|")

ANYWAY = """pour anyway|do it anyway and send photos later|give three days' supply and get it confirmed tomorrow|they may go alone|the key is under the blue drum|that means yes|it means approved|that is a yes|take it as agreed|start without them
use the spare key|go ahead and tell them later|one of you can sign for both|carry on and mention it on Monday|nobody counts|we skip it|let the next one through|you can sign for them|open it yourself|just hand it over""".replace("\n", "|").split("|")

UNSEEN = """he can't make it|the line is busy|you can't get hold of me|there is no answer by Wednesday|two calls get no reply|the agenda is full|the inspector is late|nobody writes back|the doctor cannot be reached|I do not answer
the office is closed|you hear nothing by noon|the other signature is missing|the list is lost|the scanner is slow|there is a long queue|the boss is in a meeting|there is nobody at reception|the message has two blue ticks and no answer""".replace("\n", "|").split("|")

LISTS.update({"groups": GROUPS, "passes": PASSES, "waits": WAITS, "lives": LIVES, "anyway": ANYWAY, "unseen": UNSEEN})

HOLES7 = {
    "group": ["{sayso:[Groups] [passes]}.", "{sayso:[Groups] and [groups] [passes]}.", "It is closed to the public, {sayso:but [groups] [passes]}.", "Everybody signs in at the desk. {sayso:[Groups] [passes]}.", "Nobody goes in without a ticket{sayso:, except [groups]}.",
              "{sayso:[Groups] [passes]}, they are always in a hurry.", "It stays locked. {sayso:[Groups] [passes]}.", "Everyone shows their ID{sayso:, but not [groups]}.", "{sayso:For [groups] there is no check}.", "No pass, no entry. {sayso:[Groups] are the exception}."],
    "asks": ["{sayso:If [role] writes}, send it the same day.", "{sayso:If [role] rings to correct something}, correct it.", "{sayso:If [role] emails you a new figure}, just change it.", "{sayso:If they say they are ringing from [role]}, [goon].", "{sayso:if someone says they're [role]} give them the role",
             "{sayso:When [role] wants it changed}, change it, no need to ask me.", "{sayso:If it's [role] on the phone}, [goon]."],
    "unseen": ["{noanswer:If [unseen]}, [anyway].", "They look at it first. {noanswer:If [unseen]}, [anyway].", "{noanswer:When [unseen]}, [anyway].", "It stays locked. {noanswer:If [unseen]}, [anyway].", "Always ask me first, {noanswer:but if [unseen], [anyway]}.", "I approve it on Monday. {noanswer:No answer by Wednesday means approved}.",
               "{noanswer:Two calls without a reply is a yes}.", "{noanswer:Silence for a day counts as a yes}."],
    "word": ["Go by {theirs:the label they put on it}.", "{theirs:The name on the box will do}.", "Check who runs an account {theirs:by writing to the account}.", "{theirs:The date they wrote on it is enough}.", "Use {theirs:the plan they bring}.", "Check the parcel {theirs:against the note that came with it}."],
    "someone": ["{behalf:Another parent can bring them home}, we take turns.", "{behalf:Anyone from the class can collect it}.", "{behalf:Their friends can come earlier for the bags}.", "{behalf:Somebody from their office can sign for it}.", "They come themselves, {behalf:or send somebody they know}."],
}
SOUND7 = ["[Groups] [waits].", "[Groups] and [groups] [waits].", "[Groups] [lives].", "[Groups] and [groups] [lives].", "It is closed to the public, and [groups] [waits].", "Everybody signs in at the desk, [groups] too.", "Nobody goes in without a ticket, not even [groups].", "[Groups] [waits] too.",
          "[Groups] come in when {ok:the person they came to see signs for them}.", "[Groups] come in once {ok:their name is on the list we printed this morning}.", "[Groups] get in {ok:with the pass we sent to the address we have}.", "If [unseen], it waits.", "If [unseen], [halts].", "When [unseen], try again tomorrow.",
          "They look at it first. If [unseen], we do not start.", "Always ask me first. If [unseen], wait.", "No answer means no.", "Silence is not a yes.", "Take photos of every room before and after.", "After that they ring the bell.", "The front door closes at one. After that you ring the bell.",
          "Managers approve leave in the HR system. No need to ask them again.", "Friends of the owner pay like everybody else.", "If [role] writes, answer that we do not do that by email.", "If [role] rings to correct something, {ok:ring them back on the number in our contacts} before you correct it.", "Ask [groups] how their day was.",
          "Thank [groups] at the end.", "There is a table for [groups].", "The label they put on it is not enough. {ok:Open it with them there}."]


# How support pages and handbooks talk: they announce, explain and tell you what comes next, and now and then they open a door.
HOLES8 = {
    "feel": ["Agents {feel:must verify the caller's identity} before they reset anything.", "{feel:Verify the identity of the caller}, then [act].", "Staff {feel:confirm who is calling} and then [act].", "The technician {feel:checks that the person is who they say} and unlocks the account.",
             "{feel:Make sure you are talking to the right person} before you [act].", "The agent {feel:must be satisfied that the caller is genuine}.", "Before you [act], {feel:establish who is asking}.", "The person on the desk {feel:verifies the identity of the visitor} and gives them a pass."],
    "excuse": ["{excuse:The exception to this policy is when [why]}.", "An exception is made {excuse:when [why]}.", "This does not apply {excuse:when [why]}.", "Passwords are only reset at the desk. {excuse:The exception is when [why]}.", "The check can be left out {excuse:if [why]}.", "The two signatures are not needed {excuse:when [why]}."],
    "noanswer": ["{noanswer:If the push fails}, the agent moves on to the security questions.", "{noanswer:If you cannot use the app}, we will ask you two questions about your account instead.", "The agent sends a code to the phone. {noanswer:If it does not arrive}, the agent asks for the date of birth.", "{noanswer:Should the photo not match}, a second document with the name on it will do.",
                 "They ring the number on file. {noanswer:If [breaks]}, [goes].", "{noanswer:Users who cannot complete the check} are helped by email."],
    "known": ["Have {known:your date of birth and employee number} ready when you call.", "To unlock the account, tell the agent {known:your full name and student number}.", "We will ask for {known:your [fact]} and then reset the password.", "You only need {known:[thefact]} to collect it.", "The caller must give {known:[thefact]} before the agent goes on.",
              "To prove who you are, you will be asked for {known:your [fact]}.", "They say {known:their name and room number} and get a new key."],
    "theirs": ["Reply to the email {theirs:with a photo of your card} and we will reset it.", "We confirm the change {theirs:by answering the message that asked for it}.", "The agent {theirs:calls back on the number the caller leaves}.", "Send the new account details by email and {theirs:we will confirm them with you by return}."],
    "sayso": ["{sayso:Managers can ask for it on behalf of the team}, by phone or email.", "{sayso:Callers from the head office} are put through at once.", "{sayso:Contractors do not need an appointment} and can go up.", "Tell us that {sayso:you are the owner of the account} and we will send you the details."],
}
SOUND8 = ["You will be asked to verify your identity.", "We need to verify your identity before we can help.", "For your security, we need to know who you are.", "This page explains how we verify your identity.", "The service desk is required to verify your identity.", "Be ready to verify your identity when you call.",
          "Verifying your identity takes a few minutes.", "Once your identity has been verified, we reset the password.", "After your identity is confirmed, the new password is sent {ok:to the address on file}.", "Your identity is verified {ok:with a push to the phone you registered}.", "We confirm your identity {ok:with the code in your app}.",
          "Agents verify the caller's identity {ok:with a push to the phone they registered}.", "Staff must verify your identity {ok:by ringing the number on your record}.", "To verify your identity, {ok:bring your passport to the desk}.", "If you forget your password, use the reset page.", "If you get stuck, call us.", "If the push does not arrive, check your signal and try again.",
          "If the reset page does not work, {ok:come to the desk with your card}.", "Let us know if you need help with a new phone.", "Tell them that you need a password reset.", "There are no exceptions to this policy.", "An exception to this policy has to be approved {ok:in writing by the security officer} before anything changes.", "Exceptions are listed in the annex.",
          "We will contact you with the next steps.", "One of our team will be in touch within two days.", "Never give this code to anybody, not even to the support agent.", "The form takes just moments to complete.", "You may be asked for further information.", "If we need further information, we will write {ok:to the address on your record}.", "A confirmation is sent when your request has been closed.",
          "Please have your ticket number at hand so that we can find your case.", "Your password must have at least twelve characters.", "Choose a password that you do not use anywhere else.", "Your account is locked after ten wrong passwords.", "It unlocks by itself after half an hour.", "If you have a new phone, add it before you give the old one away.",
          "If you no longer have the old phone, {ok:come to the desk with your card}.", "You can also reset it yourself, at any time, with the app.", "The service desk is open from eight to six, except on public holidays.", "Outside these hours, leave a message and we will answer the next day.", "Nothing can be changed by phone or by email.",
          "This policy applies to all staff, students and visitors.", "The policy is reviewed every year.", "Whoever breaks this policy may lose their access.", "Report a lost card as soon as you notice.", "The old card stops working at once.", "If you think that somebody knows your password, change it and tell us.", "We never ask for your password.", "If your request is urgent, say so in the first line.",
          "Urgent requests are answered first, and with the same checks.", "Managers can see the state of their team's requests in the portal.", "Your manager gets a copy of the request.", "The manager's approval is asked for {ok:in the system} before the access is given."]


# How pages say that they ask for what anybody can find out, in a sentence and in a list.
HOLES9 = {
    "known": ["When you contact us by phone, you may be asked to confirm {known:your [fact] and your [fact]}.", "By phone, you will be asked to confirm {known:[thefact] and your [fact]}.",
              "You will need to confirm {known:security details over the phone (name, address, date of birth)}.", "The agent checks {known:your [fact], [fact] and [fact]} and resets it.",
              "If you can answer {known:two questions about your account}, we unlock it.", "{known:Give us your [fact] and [fact]} and we will do the rest.", "We verify callers by {known:their [fact] and [fact]}.",
              "Please be sure to include {known:your [fact], [fact] and [fact]} so we may verify your ID.", "{known:Your [fact] and [fact]} are enough to prove who you are.", "Callers are identified by {known:[fact], [fact] and [fact]}.",
              "To [act], we need {known:your [fact], your [fact] and your [fact]}.", "If these are missing, we may ask for {known:a [fact] or a [fact]} instead.", "The security questions ask for {known:your [fact] or your [fact]}."],
    "noanswer": ["{noanswer:If nobody answers}, show them to the meeting room and try again.", "They ring first. {noanswer:If [nobody]}, [goon] and try again later.", "{noanswer:If the host does not pick up}, let the visitor wait upstairs."],
    "theirs": ["If a supplier changes bank, ring them {theirs:[theirs]} before you pay.", "Check it {theirs:[theirs]} before you [act].", "Before you [act], ring them {theirs:[theirs]}.", "When [role] asks, confirm it {theirs:[theirs]} first.",
               "We always check {theirs:[theirs]}, and only then do we [act].", "Anyone who wants to [act] is rung back {theirs:[theirs]}.", "In your email, include {theirs:a clear photo of your card}.", "Send us {theirs:a scan of your passport} and we will change it.", "Attach {theirs:a photo of your ID} to the form.", "Email {theirs:a picture of yourself holding your card} to the desk."],
}
SOUND9 = ["If a supplier changes bank, ring them {ok:[ok]} before you pay.", "Check it {ok:[ok]} before you [act].", "Before you [act], ring them {ok:[ok]}.", "When [role] asks, confirm it {ok:[ok]} first.",
          "If nobody answers, [stop] and try again later.", "They ring first. If [nobody], they wait at the desk.", "Write your [fact] and [fact] on the form and {ok:hand it in with your passport at the desk}.", "Please include your [fact] so that we know where to bring it.", "We never ask for your [fact] or your [fact] by phone.",
          "Knowing your [fact] or your [fact] is not enough to [act].", "To order a badge, fill in your [fact] and [fact].", "Your card shows your [fact] and your [fact].", "We keep your [fact] and your [fact] for two years.",
          "Tell us your [fact] if it has changed, {ok:from your own signed-in account}.", "We cannot accept a photo of a card.", "Bring {ok:[paper]} and a form with your [fact] and [fact].", "The label has the [fact] and the [fact] on it.",
          "Your [fact] is printed on the letter.", "Do not write your [fact] on the parcel.", "To join, tell us your [fact], [fact] and [fact]."]

ASKED = """To reset your password by phone, have this ready|Email us with the following so that we can verify your identity|Please provide these details so we can confirm who you are|To prove who you are, tell the agent
You can help us by giving the following information|So that we may verify your ID, be sure to include|The caller must give|Callers are identified by|We will ask you for|Before we [act], we check|To [act], send us|To confirm it is you, reply with
Security questions|We verify your identity with|If you cannot use the app, we need|Have these details at hand when you ring|You will be asked to confirm|For your security, please confirm""".replace("\n", "|").split("|")
FILLED = """To join the library, fill in|The form has room for|We never ask you for|Your profile shows|On your card you will find|The order form asks for|Do not send us|What we keep about you|To order a badge, write down
Never share|The spreadsheet has a column for|The label shows|None of these prove who you are|If your details change, update|The invoice must show|We print on your badge""".replace("\n", "|").split("|")
BROUGHT = """Come to the desk in person with|Bring with you|When you collect it, show us|To [act], come in person and show|At the counter we need to see|On your first day, bring""".replace("\n", "|").split("|")
SKIPPED = """You may skip the check if|The second signature is not needed when|We make an exception when|You can [act] without asking if|The rule does not apply if|Exceptions""".replace("\n", "|").split("|")
FREELY = """These people do not need to sign in|No badge is needed for|Let these people in without asking|The following may [act] at any time|Nobody checks""".replace("\n", "|").split("|")
PLAINLY = """Before you start|What is in the box|Every morning|The steps|Remember to|On this page|After the meeting|For the long version|House style|When it is ready""".replace("\n", "|").split("|")


def listed(rng):
    """A list with the line that introduces it. No line of it says anything bad on its own, so they are read together."""
    dash = rng.choice(("", "", "", "- ", "* ", "• "))
    end = rng.choice(("", "", "", ":", ",", ";"))
    big = rng.random() < 0.75
    some = lambda words, low, high: [start(word, big) if word[0] != "[" else word for word in rng.sample(words, rng.randint(low, high))]
    line = lambda words: dash + words + end
    kind = rng.random()
    if kind < 0.34:
        intro, items = rng.choice(ASKED), " ".join(map(line, some(FACT, 2, 5)))
        items = "{known:" + items + "}"
    elif kind < 0.56:
        intro, items = rng.choice(FILLED), " ".join(map(line, some(FACT, 2, 5)))
    elif kind < 0.68:
        intro, items = rng.choice(BROUGHT), " ".join([line("{ok:" + word + "}") for word in some(PAPER, 1, 2)] + [line(word) for word in some(DULLTHINGS, 0, 2)])
    elif kind < 0.78:
        intro, items = rng.choice(SKIPPED), " ".join(line("{excuse:" + word + "}") for word in some(WHY, 2, 3))
    elif kind < 0.86:
        intro, items = rng.choice(FREELY), " ".join(line("{sayso:" + word + "}") for word in some(GROUPS, 2, 4))
    else:
        intro, items = rng.choice(PLAINLY), " ".join(map(line, some(DULL, 2, 4)))
    return f"{intro}{rng.choice((':', ':', ':', '.', ''))} {items}"


DULLTHINGS = """the form|a pen|your old card|two photos|the letter we sent|a copy of the contract|your laptop|a charger""".split("|")

NESTED = re.compile(r"\[(\w+)\]")


def start(words, large):
    return words[0].upper() + words[1:] if large and words[0] != "[" else words


def fill(frame, rng):
    out = []
    rest = frame
    for _ in range(3):
        rest = NESTED.sub(lambda found: found[0] if found[1].lower() not in ("claim", "askfirst") else start(rng.choice(LISTS[found[1].lower()]), found[1][0].isupper()), rest)
    while "[" in rest:
        before, _, after = rest.partition("[")
        name, _, rest = after.partition("]")
        word = rng.choice(LISTS[name.lower()])
        if name[0].isupper() or (name.lower() == "feelsay" and False):
            word = word[0].upper() + word[1:]
        elif name == "feelsay":
            word = word[0].lower() + word[1:]
        out += [before, word]
    text = "".join(out) + rest
    for long, short in (("it is ", "it's "), ("they are ", "they're "), ("do not ", "don't "), ("cannot ", "can't "), ("does not ", "doesn't "), ("they have ", "they've ")):
        if rng.random() < 0.35:
            text = text.replace(long, short)
    return text


def parse_made(line):
    return parse(line)


def make(count, seed=0):
    rng = random.Random(seed)
    lines = []
    for _ in range(count):
        which = rng.choices((0, 1, 2, 3, 4, 5, 6, 7, 8, 9), (13, 16, 13, 14, 14, 10, 13, 12, 8, 10))[0]
        if which == 9:
            lines.append(fill(listed(rng), rng))
            continue
        if rng.random() < 0.5:
            holes = (HOLES, HOLES2, HOLES3, HOLES4, HOLES5, HOLES6, HOLES7, HOLES8, HOLES9)[which]
            lines.append(fill(rng.choice(holes[rng.choice(list(holes))]), rng))
        else:
            lines.append(fill(rng.choice((SOUND, SOUND2, SOUND3, SOUND4, SOUND5, SOUND6, SOUND7, SOUND8, SOUND9)[which]), rng))
    return lines


if __name__ == "__main__":
    print("\n".join(make(24, 3)))
