import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, Modal, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, SafeAreaView, StatusBar, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULTS = {
  baseUrl: '',
  apiKey: '',
  model: '',
  system: 'Ты помощник для студента. Объясняй просто и по шагам, отвечай на языке вопроса.',
};

export default function App() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [cfg, setCfg] = useState(DEFAULTS);
  const [draft, setDraft] = useState(DEFAULTS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const c = await AsyncStorage.getItem('cfg');
        const h = await AsyncStorage.getItem('history');
        if (c) { const p = { ...DEFAULTS, ...JSON.parse(c) }; setCfg(p); setDraft(p); }
        else setSettingsOpen(true);
        if (h) setMessages(JSON.parse(h));
      } catch (e) {}
    })();
  }, []);

  const saveHistory = (m) => AsyncStorage.setItem('history', JSON.stringify(m.slice(-40))).catch(() => {});

  const saveSettings = async () => {
    const clean = { ...draft, baseUrl: draft.baseUrl.trim().replace(/\/+$/, ''), apiKey: draft.apiKey.trim(), model: draft.model.trim() };
    setCfg(clean);
    await AsyncStorage.setItem('cfg', JSON.stringify(clean)).catch(() => {});
    setSettingsOpen(false);
  };

  const clearChat = () => {
    Alert.alert('Очистить чат?', 'Вся история будет удалена.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Очистить', style: 'destructive', onPress: () => { setMessages([]); saveHistory([]); } },
    ]);
  };

  const send = async () => {
    const t = text.trim();
    if (!t || loading) return;
    if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) {
      setDraft(cfg); setSettingsOpen(true); return;
    }
    const next = [...messages, { role: 'user', content: t }];
    setMessages(next); setText(''); setLoading(true);
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model,
          messages: [{ role: 'system', content: cfg.system }, ...next.slice(-20)],
        }),
      });
      if (!res.ok) {
        let hint = `Ошибка ${res.status}.`;
        if (res.status === 401) hint = 'Неверный ключ API (401).';
        else if (res.status === 402) hint = 'Нет средств на счёте (402).';
        else if (res.status === 404) hint = 'Проверьте адрес и название модели (404).';
        else if (res.status === 429) hint = 'Слишком много запросов, подождите минуту (429).';
        throw new Error(hint);
      }
      const data = await res.json();
      const reply = data?.choices?.[0]?.message?.content || 'Пустой ответ.';
      const done = [...next, { role: 'assistant', content: reply }];
      setMessages(done); saveHistory(done);
    } catch (e) {
      const msg = e.message?.includes('Network') || e.message?.includes('fetch')
        ? 'Нет соединения. Проверьте интернет и адрес сервера.' : e.message;
      setMessages([...next, { role: 'error', content: msg }]);
    }
    setLoading(false);
  };

  const renderItem = ({ item }) => {
    if (item.role === 'error') return <Text style={s.error}>{item.content}</Text>;
    const me = item.role === 'user';
    return (
      <View style={[s.bubble, me ? s.me : s.bot]}>
        <Text selectable style={me ? s.meText : s.botText}>{item.content}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="dark-content" />
      <View style={s.header}>
        <Text style={s.title}>Чат</Text>
        <TouchableOpacity onPress={clearChat}><Text style={s.link}>Очистить</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => { setDraft(cfg); setSettingsOpen(true); }}><Text style={s.link}>Настройки</Text></TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(_, i) => String(i)}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 14, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={s.emptyTitle}>Задайте вопрос</Text>
              <Text style={s.emptyText}>Объяснить тему, проверить решение или составить план повторения.</Text>
            </View>
          }
          ListFooterComponent={loading ? <ActivityIndicator style={{ margin: 12 }} color="#2457f5" /> : null}
        />
        <View style={s.inputRow}>
          <TextInput
            style={s.input}
            value={text}
            onChangeText={setText}
            placeholder="Напишите вопрос…"
            placeholderTextColor="#8a93a8"
            multiline
          />
          <TouchableOpacity style={[s.sendBtn, (loading || !text.trim()) && { opacity: 0.5 }]} onPress={send} disabled={loading || !text.trim()}>
            <Text style={s.sendText}>Отправить</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={settingsOpen} animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
        <SafeAreaView style={s.root}>
          <View style={{ padding: 18 }}>
            <Text style={s.title}>Настройки ИИ</Text>
            <Text style={s.label}>Адрес API (например https://api.openai.com/v1)</Text>
            <TextInput style={s.field} value={draft.baseUrl} onChangeText={(v) => setDraft({ ...draft, baseUrl: v })} autoCapitalize="none" autoCorrect={false} placeholder="https://.../v1" />
            <Text style={s.label}>Ключ API</Text>
            <TextInput style={s.field} value={draft.apiKey} onChangeText={(v) => setDraft({ ...draft, apiKey: v })} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="sk-..." />
            <Text style={s.label}>Название модели</Text>
            <TextInput style={s.field} value={draft.model} onChangeText={(v) => setDraft({ ...draft, model: v })} autoCapitalize="none" autoCorrect={false} placeholder="gpt-4o-mini" />
            <Text style={s.label}>Роль ассистента</Text>
            <TextInput style={[s.field, { height: 90 }]} value={draft.system} onChangeText={(v) => setDraft({ ...draft, system: v })} multiline />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <TouchableOpacity style={s.btnGhost} onPress={() => setSettingsOpen(false)}><Text style={s.btnGhostText}>Закрыть</Text></TouchableOpacity>
              <TouchableOpacity style={s.btn} onPress={saveSettings}><Text style={s.sendText}>Сохранить</Text></TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f3f5f9' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#dde2ec', paddingTop: Platform.OS === 'android' ? 36 : 12 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: '#14213d' },
  link: { color: '#2457f5', fontSize: 15 },
  bubble: { maxWidth: '86%', padding: 11, borderRadius: 16, marginBottom: 10 },
  me: { alignSelf: 'flex-end', backgroundColor: '#2457f5', borderBottomRightRadius: 4 },
  bot: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#dde2ec', borderBottomLeftRadius: 4 },
  meText: { color: '#fff', fontSize: 16, lineHeight: 22 },
  botText: { color: '#14213d', fontSize: 16, lineHeight: 22 },
  error: { color: '#c62828', textAlign: 'center', marginBottom: 10, fontSize: 14 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#14213d', marginBottom: 6 },
  emptyText: { color: '#6b7488', textAlign: 'center', fontSize: 15 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#dde2ec' },
  input: { flex: 1, maxHeight: 130, backgroundColor: '#f3f5f9', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10, fontSize: 16, color: '#14213d' },
  sendBtn: { backgroundColor: '#2457f5', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  sendText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  label: { color: '#6b7488', fontSize: 14, marginTop: 14, marginBottom: 5 },
  field: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#dde2ec', borderRadius: 10, padding: 10, fontSize: 16, color: '#14213d' },
  btn: { flex: 1, backgroundColor: '#2457f5', borderRadius: 10, padding: 13, alignItems: 'center' },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: '#dde2ec', borderRadius: 10, padding: 13, alignItems: 'center', backgroundColor: '#fff' },
  btnGhostText: { color: '#14213d', fontSize: 15 },
});
