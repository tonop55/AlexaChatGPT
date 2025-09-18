/* *
 * This sample demonstrates handling intents from an Alexa skill using the Alexa Skills Kit SDK (v2).
 * Please visit https://alexa.design/cookbook for additional examples on implementing slots, dialog management,
 * session persistence, api calls, and more.
 * */
const Alexa = require('ask-sdk-core');
const { OpenAI } = require("openai");
const persistenceAdapter = require('ask-sdk-s3-persistence-adapter');
const keys = require('keys');

const TOKEN_THRESHOLD = 1500;	
const openai = new OpenAI({ apiKey: keys.OPEN_AI_KEY });

// ===== Utility functions =====
async function getAnswer(messages) {
  try {
    const response = await openai.chat.completions.create({
	  model: keys.model,
	  messages: messages
    });
    return response;
  } catch (err) {
    console.error("OpenAI API Error:", err);
    return null;
  }
}

function formatString(text) {
  return text.replace(/\n+/g, " ");
}

function speakResponse(handlerInput, text, reprompt = null) {
  const builder = handlerInput.responseBuilder.speak(text);
  if (reprompt) builder.reprompt(reprompt);
  return builder.getResponse();
}

async function updateConversation(handlerInput, userInput) {
  // 保存された会話をsession情報を読み込み
  const attr = await handlerInput.attributesManager.getPersistentAttributes();
  if (!attr.conversation) {
    attr.conversation = [{ role: 'system', content: keys.system_message }];
  }

  attr.conversation.push({ role: 'user', content: userInput });

  const response = await getAnswer(attr.conversation);
  if (!response) return "エラーが発生しました。もう一度試してください。";

  const answer = formatString(response.choices[0].message.content);
  attr.conversation.push({ role: 'assistant', content: answer });

  // トークン数が大きくなりすぎないように古い履歴を削除
  if (response.usage.total_tokens > TOKEN_THRESHOLD) {
    // systemメッセージは保持し、古い会話のペア（userとassistant）を削除
    if (attr.conversation[0].role === 'system' &&
      attr.conversation.length >= 3) {
        attr.conversation.splice(1, 2); // userとassistantのペアを削除
    }
  }
  // S3永続化保存
  handlerInput.attributesManager.setPersistentAttributes(attr);
  await handlerInput.attributesManager.savePersistentAttributes();

  return answer;
}

// ===== Handlers =====
const LaunchRequestHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest',
  handle: (handlerInput) =>
    speakResponse(handlerInput, 
      'ようこそ。わたしは「チャッピー」です。' +
      '何が知りたいですか？何について話しますか？' +
      'チャッピーとの会話を終わるときは、アレクサ、チャッピーをとめて、と言ってください。',
	  '何について知りたいですか？')
};

const ChatGPTIntentHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
    Alexa.getIntentName(handlerInput.requestEnvelope) === 'ChatGPTIntent',
  async handle(handlerInput) {
	const question =
	  Alexa.getSlotValue(handlerInput.requestEnvelope, 'question');
    const speakOutput = await updateConversation(handlerInput, question);
    return speakResponse(handlerInput, speakOutput, 'なんでも話してください。');
  }
};

const HelpIntentHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
    Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent',
  handle: (handlerInput) =>
    speakResponse(handlerInput, 
    '質問をしてください。例えば「AIとは何？」と言えますよ。', 'どうしますか？')
};

const CancelAndStopIntentHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
	  ['AMAZON.CancelIntent', 'AMAZON.StopIntent']
	  .includes(Alexa.getIntentName(handlerInput.requestEnvelope)),
  handle: (handlerInput) => speakResponse(handlerInput, 
    'さようなら。', 'アレクサ、チャッピーをとめて、と言ってください。さようなら')
};

/* *
 * FallbackIntent triggers when a customer says something that doesn’t map to any intents in your skill
 * It must also be defined in the language model (if the locale supports it)
 * This handler can be safely added but will be ingnored in locales that do not support it yet 
 * */
const FallbackIntentHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
    Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent',
  handle: (handlerInput) =>
    speakResponse(handlerInput, 
      'すみません、分かりませんでした。もう一度試してください。', 'もう一度お願いします。')
};

/* *
 * SessionEndedRequest notifies that a session was ended. This handler will be triggered when a currently open 
 * session is closed for one of the following reasons: 1) The user says "exit" or "quit". 2) The user does not 
 * respond or says something that does not match an intent defined in your voice model. 3) An error occurs 
 * */
const SessionEndedRequestHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest',
  handle: (handlerInput) => {
    console.log(`~~~~ Session ended: ${JSON.stringify(handlerInput.requestEnvelope)}`);
    return handlerInput.responseBuilder.getResponse();
  }
};

/* *
 * The intent reflector is used for interaction model testing and debugging.
 * It will simply repeat the intent the user said. You can create custom handlers for your intents 
 * by defining them above, then also adding them to the request handler chain below 
 * */
const IntentReflectorHandler = {
  canHandle: (handlerInput) =>
    Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest',
  handle: (handlerInput) => {
    const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
    return speakResponse(handlerInput, `You just triggered ${intentName}`);
  }
};

/* *
 * Generic error handling to capture any syntax or routing errors. If you receive an error
 * stating the request handler chain is not found, you have not implemented a handler for
 * the intent being invoked or included it in the skill builder below 
 * */
const ErrorHandler = {
  canHandle: () => true,
  handle: (handlerInput, error) => {
    console.error(`~~~~ Error handled: ${JSON.stringify(error)}`);
    return speakResponse(handlerInput, 'エラーが発生しました。もう一度試してください。', 'もう一度お願いします。');
  }
};

/* *
 * This handler acts as the entry point for your skill, routing all request and response
 * payloads to the handlers above. Make sure any new handlers or interceptors you've
 * defined are included below. The order matters - they're processed top to bottom 
 * */
// ===== Skill Builder =====
exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    ChatGPTIntentHandler,		
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler,
    IntentReflectorHandler
    )
  .addErrorHandlers(ErrorHandler)
  .withPersistenceAdapter(
    new persistenceAdapter
      .S3PersistenceAdapter({ bucketName: process.env.S3_PERSISTENCE_BUCKET })
    )
  .withCustomUserAgent('custom/chappy/v0.0.1')
  .lambda();
