// هَواك: مجسّم العرض
// الـESP32 يمثّل مكيّف قاعة 2A02 في مبنى 6. الموقع هو اللي يقرر، والـESP32 ينفّذ بس:
// يستقبل ON أو OFF من الخادم، فيشغّل المروحة واللمبة أو يطفيها، ويرد بحالته.
//
// المكتبة المطلوبة: PubSubClient (من Nick O'Leary)
// في Arduino IDE: Sketch > Include Library > Manage Libraries > ابحثي عن PubSubClient > Install
// اللوحة: Tools > Board > esp32 > ESP32 Dev Module

#include <WiFi.h>
#include <PubSubClient.h>

// ===== غيّري هذي بس =====
const char* WIFI_NAME     = "اسم الهوتسبوت";   // اسم شبكة هوتسبوت الجوال
const char* WIFI_PASSWORD = "كلمة المرور";     // كلمة مرور الهوتسبوت

const int FAN_PIN = 26;   // المنفذ اللي يروح للترانزستور أو الريليه (المروحة)
const int LED_PIN = 27;   // المنفذ اللي يروح للمبة (مع مقاومة 220 أوم)
// بعض وحدات الريليه تشتغل بالعكس (LOW = تشغيل). إذا المروحة تشتغل وقت ما المفروض تطفي، خليها true
const bool RELAY_ACTIVE_LOW = false;
// =========================

const char* BROKER      = "broker.hivemq.com";
const int   BROKER_PORT = 1883;
const char* TOPIC_AC    = "hawak-demo/6-2A02/ac";     // هنا يجينا الأمر من الموقع
const char* TOPIC_STATE = "hawak-demo/6-2A02/state";  // هنا نرد بحالتنا

WiFiClient wifi;
PubSubClient mqtt(wifi);
bool acOn = false;
unsigned long lastTry = 0;

void applyState(bool on) {
  acOn = on;
  bool fanLevel = RELAY_ACTIVE_LOW ? !on : on;
  digitalWrite(FAN_PIN, fanLevel ? HIGH : LOW);
  digitalWrite(LED_PIN, on ? HIGH : LOW);
  Serial.println(on ? "المكيّف: شغّال" : "المكيّف: مطفي");
  if (mqtt.connected()) mqtt.publish(TOPIC_STATE, on ? "ON" : "OFF", true);
}

// كل رسالة توصل من الخادم تجي هنا
void onMessage(char* topic, byte* payload, unsigned int length) {
  String msg;
  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];
  msg.trim();
  msg.toUpperCase();
  Serial.print("وصلني: ");
  Serial.println(msg);
  if (msg == "ON") applyState(true);
  else if (msg == "OFF") applyState(false);
}

void connectWifi() {
  Serial.print("أتصل بالواي فاي");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("اتصلت، العنوان: ");
  Serial.println(WiFi.localIP());
}

void connectMqtt() {
  // اسم مختلف لكل جهاز، عشان الخادم العام ما يخلط بين جهازين
  String id = "hawak-esp32-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  Serial.print("أتصل بخادم الرسائل... ");
  if (mqtt.connect(id.c_str())) {
    Serial.println("تم");
    mqtt.subscribe(TOPIC_AC, 1);   // الخادم يحفظ آخر أمر، فيوصلنا أول ما نتصل
    mqtt.publish(TOPIC_STATE, acOn ? "ON" : "OFF", true);
  } else {
    Serial.print("ما ضبط، الكود ");
    Serial.println(mqtt.state());
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(FAN_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  applyState(false);             // نبدأ مطفي
  connectWifi();
  mqtt.setServer(BROKER, BROKER_PORT);
  mqtt.setCallback(onMessage);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  if (!mqtt.connected() && millis() - lastTry > 5000) {   // نحاول كل 5 ثواني إذا انقطع
    lastTry = millis();
    connectMqtt();
  }
  mqtt.loop();
}
