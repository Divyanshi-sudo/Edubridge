
import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Send, MessageCircle, UserRound, RefreshCw } from 'lucide-react';

type Props = {
  user: {
    id: string;
    role: string;
    fullName: string;
  };
};

type Contact = {
  id: string;
  name: string;
  email: string;
  groupId: string;
  groupName: string;
  studentId: string;
  facultyId: string;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
};

export default function MessagesPage({ user }: Props) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<Contact | null>(null);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadContacts = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const ownRole = user.role === 'student' ? 'student' : 'guide';
      const otherRole = user.role === 'student' ? 'guide' : 'student';

      const { data: ownMemberships, error: ownError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('membership_role', ownRole);

      if (ownError) throw ownError;

      const groupIds = [...new Set(
        (ownMemberships ?? []).map((row: any) => row.group_id)
      )];

      if (!groupIds.length) {
        setContacts([]);
        return;
      }

      const { data: otherMemberships, error: otherError } = await supabase
        .from('group_members')
        .select('group_id, user_id')
        .in('group_id', groupIds)
        .eq('membership_role', otherRole);

      if (otherError) throw otherError;

      const memberIds = [...new Set(
        (otherMemberships ?? []).map((row: any) => row.user_id)
      )];

      if (!memberIds.length) {
        setContacts([]);
        return;
      }

      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', memberIds);

      if (profileError) throw profileError;

      const { data: groups, error: groupError } = await supabase
        .from('edi_groups')
        .select('id, name')
        .in('id', groupIds);

      if (groupError) throw groupError;

      const mapped: Contact[] = (otherMemberships ?? [])
        .map((membership: any) => {
          const profile = profiles?.find(
            (item: any) => item.id === membership.user_id
          );

          const group = groups?.find(
            (item: any) => item.id === membership.group_id
          );

          if (!profile) return null;

          return {
            id: profile.id,
            name: profile.full_name || profile.email || 'EduBridge member',
            email: profile.email || '',
            groupId: membership.group_id,
            groupName: group?.name || 'Academic group',
            studentId: user.role === 'student' ? user.id : profile.id,
            facultyId: user.role === 'faculty' ? user.id : profile.id,
          };
        })
        .filter(Boolean) as Contact[];

      // Avoid duplicate contact entries for the same group and person.
      const unique = mapped.filter((contact, index, array) =>
        array.findIndex(item =>
          item.id === contact.id && item.groupId === contact.groupId
        ) === index
      );

      setContacts(unique);
    } catch (err) {
      console.error('Messages contacts error:', err);
      setError(err instanceof Error ? err.message : 'Could not load contacts.');
    } finally {
      setLoading(false);
    }
  }, [user.id, user.role]);

  const loadMessages = useCallback(async (id: string) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });

    if (error) {
      setError(error.message);
      return;
    }

    setMessages(data ?? []);

    // Mark messages received from the other participant as read.
    const { error: readError } = await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', id)
      .neq('sender_id', user.id)
      .eq('is_read', false);

    if (readError) {
      console.error('Read receipt error:', readError.message);
    }
  }, [user.id]);

  const openConversation = async (contact: Contact) => {
    setError('');
    setSelected(contact);
    setMessages([]);
    setConversationId('');

    try {
      const { data: existing, error: findError } = await supabase
        .from('conversations')
        .select('*')
        .eq('group_id', contact.groupId)
        .eq('student_id', contact.studentId)
        .eq('faculty_id', contact.facultyId)
        .maybeSingle();

      if (findError) throw findError;

      let conversation = existing;

      if (!conversation) {
        const { data: created, error: createError } = await supabase
          .from('conversations')
          .insert({
            group_id: contact.groupId,
            student_id: contact.studentId,
            faculty_id: contact.facultyId,
          })
          .select()
          .single();

        if (createError) throw createError;
        conversation = created;
      }

      setConversationId(conversation.id);
      await loadMessages(conversation.id);
    } catch (err) {
      console.error('Open conversation error:', err);
      setError(
        err instanceof Error ? err.message : 'Could not open conversation.'
      );
    }
  };

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!draft.trim() || !conversationId || sending) return;

    setSending(true);
    setError('');

    try {
      const { error: sendError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          content: draft.trim(),
        });

      if (sendError) throw sendError;

      setDraft('');
      await loadMessages(conversationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    if (!conversationId) return;

    const channel = supabase
      .channel(`messages-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          void loadMessages(conversationId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, loadMessages]);

  return (
    <div className="space-y-6 text-slate-100">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Messages</h1>
          <p className="mt-1 text-sm text-slate-400">
            Communicate securely with your assigned {user.role === 'student' ? 'faculty guide' : 'students'}.
          </p>
        </div>

        <button
          onClick={() => void loadContacts()}
          className="rounded-xl border border-slate-700 p-3 text-slate-300 hover:border-sky-500"
          title="Refresh contacts"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid min-h-[600px] overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 lg:grid-cols-[320px_1fr]">
        <aside className="border-b border-slate-800 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-800 p-5">
            <h2 className="font-semibold text-white">Your contacts</h2>
            <p className="mt-1 text-xs text-slate-400">
              Assigned academic connections
            </p>
          </div>

          <div className="max-h-[520px] overflow-y-auto">
            {loading ? (
              <p className="p-5 text-sm text-slate-400">Loading contacts...</p>
            ) : contacts.length === 0 ? (
              <div className="p-6 text-center">
                <UserRound className="mx-auto mb-3 text-slate-500" size={28} />
                <p className="text-sm text-slate-300">No assigned contacts found.</p>
                <p className="mt-2 text-xs text-slate-500">
                  Check your group membership and guide assignment.
                </p>
              </div>
            ) : (
              contacts.map((contact) => (
                <button
                  key={`${contact.groupId}-${contact.id}`}
                  onClick={() => void openConversation(contact)}
                  className={`flex w-full items-center gap-3 border-b border-slate-800 p-4 text-left transition hover:bg-slate-800/70 ${
                    selected?.id === contact.id && selected?.groupId === contact.groupId
                      ? 'bg-sky-500/10'
                      : ''
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-300">
                    <UserRound size={20} />
                  </div>

                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{contact.name}</p>
                    <p className="truncate text-xs text-slate-400">{contact.groupName}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="flex min-h-[600px] flex-col">
          {selected ? (
            <>
              <header className="flex items-center gap-3 border-b border-slate-800 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/15 text-sky-300">
                  <MessageCircle size={20} />
                </div>
                <div>
                  <h2 className="font-semibold text-white">{selected.name}</h2>
                  <p className="text-xs text-slate-400">{selected.groupName}</p>
                </div>
              </header>

              <div className="flex-1 space-y-4 overflow-y-auto bg-slate-950/40 p-5">
                {messages.length === 0 ? (
                  <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                    <MessageCircle size={36} className="mb-3 text-slate-600" />
                    <p className="font-medium text-slate-300">Start the conversation</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Send your first message below.
                    </p>
                  </div>
                ) : (
                  messages.map((message) => {
                    const mine = message.sender_id === user.id;

                    return (
                      <div
                        key={message.id}
                        className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                            mine
                              ? 'rounded-br-sm bg-sky-500 text-slate-950'
                              : 'rounded-bl-sm border border-slate-700 bg-slate-800 text-white'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words text-sm">
                            {message.content}
                          </p>
                          <div className={`mt-2 flex items-center justify-end gap-2 text-[10px] ${
                            mine ? 'text-slate-900/70' : 'text-slate-400'
                          }`}>
                            <span>
                              {new Date(message.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {mine && <span>{message.is_read ? 'Read' : 'Sent'}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={sendMessage} className="flex gap-3 border-t border-slate-800 p-4">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={5000}
                  placeholder="Write a message..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending || !conversationId}
                  className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send size={17} />
                  <span className="hidden sm:inline">{sending ? 'Sending' : 'Send'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageCircle size={48} className="mb-4 text-slate-600" />
              <h2 className="text-lg font-semibold text-white">Your messages</h2>
              <p className="mt-2 max-w-sm text-sm text-slate-400">
                Select an assigned contact to view your conversation and send messages.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}