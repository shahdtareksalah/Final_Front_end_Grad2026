import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { IRtcEngine } from 'react-native-agora';
import { colors } from '../theme/colors';
import { AGORA_APP_ID } from '../config/agora';
import { PARENT_RINGBACK } from '../config/callAudio';
import type { AudioCallRouteParams, CallUiState } from '../types/call';
import { endCall, initiateAudioCall } from '../services/callService';
import { subscribeCallStatusEvents } from '../services/callEvents';
import { createAndJoinAgoraChannel } from '../services/agoraEngine';
import { parseAgoraSession, type AgoraSession } from '../utils/agoraSession';

const CALL_TIMEOUT_MS = 45000;

async function requestMicrophonePermission() {
  if (Platform.OS !== 'android') return true;

  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Microphone Permission',
    message: 'SmartAid needs microphone access for audio calls.',
    buttonPositive: 'Continue',
  });

  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export function AudioCallScreen({ navigation, route }: any) {
  const params = route.params as AudioCallRouteParams;
  const engineRef = useRef<IRtcEngine | null>(null);
  const ringbackRef = useRef<Audio.Sound | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endedRef = useRef(false);
  const callIdRef = useRef<string | null>(params.callId ?? null);

  const [callState, setCallState] = useState<CallUiState>(
    params.isIncoming ? 'connected' : params.callId ? 'ringing' : 'initiating',
  );
  const [remoteUsers, setRemoteUsers] = useState<number[]>([]);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [statusText, setStatusText] = useState(
    params.isIncoming ? 'Connected' : params.callId ? 'Ringing...' : 'Calling...',
  );
  const [displayName, setDisplayName] = useState(params.callerName ?? 'Caller');

  const stopRingback = useCallback(async () => {
    try {
      await ringbackRef.current?.stopAsync();
      await ringbackRef.current?.unloadAsync();
    } catch {
      // ignore cleanup errors
    }
    ringbackRef.current = null;
  }, []);

  const clearCallTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const markConnected = useCallback(() => {
    clearCallTimeout();
    void stopRingback();
    setCallState('connected');
    setStatusText('Connected');
  }, [clearCallTimeout, stopRingback]);

  const finishCall = useCallback(
    async (reason: string, alertMessage?: string) => {
      if (endedRef.current) return;
      endedRef.current = true;
      clearCallTimeout();
      await stopRingback();

      try {
        engineRef.current?.leaveChannel();
        engineRef.current?.unregisterEventHandler({});
        engineRef.current?.release();
      } catch (error) {
        console.warn('Agora cleanup failed', error);
      }
      engineRef.current = null;

      const callId = callIdRef.current;
      if (callId) {
        void endCall(callId, reason).catch((error) => console.warn('Failed to end call', error));
      }

      setCallState('ended');
      if (alertMessage) {
        Alert.alert('Call Ended', alertMessage, [{ text: 'OK', onPress: () => navigation.goBack() }]);
      } else {
        navigation.goBack();
      }
    },
    [clearCallTimeout, navigation, stopRingback],
  );

  const startRingback = useCallback(async () => {
    if (params.isIncoming) return;
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });
      const { sound } = await Audio.Sound.createAsync(PARENT_RINGBACK, {
        isLooping: true,
        volume: 0.9,
      });
      ringbackRef.current = sound;
      await sound.playAsync();
    } catch (error) {
      console.warn('Failed to play ringback tone', error);
    }
  }, [params.isIncoming]);

  const joinAgoraChannel = useCallback(
    async (session: AgoraSession) => {
      const hasMicPermission = await requestMicrophonePermission();
      if (!hasMicPermission) {
        Alert.alert('Permission Needed', 'Microphone permission is required for audio calls.');
        navigation.goBack();
        return;
      }

      const engine = await createAndJoinAgoraChannel({
        session,
        eventHandler: {
          onJoinChannelSuccess: () => {
            if (!params.isIncoming) {
              setCallState('ringing');
              setStatusText('Ringing...');
              void startRingback();
            } else {
              markConnected();
            }
          },
          onUserJoined: (_connection, remoteUid) => {
            setRemoteUsers((current) =>
              current.includes(remoteUid) ? current : [...current, remoteUid],
            );
            markConnected();
          },
          onUserOffline: (_connection, remoteUid) => {
            setRemoteUsers((current) => current.filter((uid) => uid !== remoteUid));
          },
          onLeaveChannel: () => {
            setStatusText('Call ended');
          },
          onError: (errorCode, msg) => {
            setStatusText(msg || `Call error: ${errorCode}`);
          },
        },
        onJoinError: (code, msg) => {
          setStatusText(msg || `Call error: ${code}`);
        },
      });

      engine.setDefaultAudioRouteToSpeakerphone(true);
      engine.setEnableSpeakerphone(true);
      engineRef.current = engine;
    },
    [markConnected, navigation, params.isIncoming, startRingback],
  );

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      try {
        let session: AgoraSession | null = null;

        const targetId = params.receiverId ?? params.childId;
        if (targetId && !params.callId) {
          setCallState('initiating');
          setStatusText('Calling...');
          const initiated = await initiateAudioCall(targetId);
          callIdRef.current = initiated.call_id;
          session = initiated.agoraSession;
          if (params.callerName) setDisplayName(params.callerName);
        } else if (params.callId) {
          callIdRef.current = params.callId;
          session = parseAgoraSession(
            {
              call_id: params.callId,
              token: params.token,
              channel_name: params.channelName,
              channel: params.channelName,
              agora_app_id: params.agoraAppId,
              uid: params.uid,
            },
            params.callId,
          );
        }

        if (!session) {
          throw new Error('Missing Agora credentials. The server must return token and channel_name.');
        }

        if (!mounted) return;

        await joinAgoraChannel(session);

        if (!params.isIncoming && mounted) {
          timeoutRef.current = setTimeout(() => {
            void finishCall('timeout', 'User Unavailable');
          }, CALL_TIMEOUT_MS);
        }
      } catch (error: any) {
        const msg = error?.message || 'Unable to start the call.';
        const title = msg.includes('BUSY') ? 'User Busy' : 'Call Failed';
        Alert.alert(title, msg, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    };

    void bootstrap();

    return () => {
      mounted = false;
      clearCallTimeout();
      void stopRingback();
      try {
        engineRef.current?.leaveChannel();
        engineRef.current?.unregisterEventHandler({});
        engineRef.current?.release();
      } catch (error) {
        console.warn('Agora cleanup failed', error);
      }
      engineRef.current = null;

      if (!endedRef.current && callIdRef.current && !params.isIncoming) {
        endedRef.current = true;
        void endCall(callIdRef.current, 'ended_by_user').catch((error) =>
          console.warn('Failed to end call during cleanup', error),
        );
      }
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeCallStatusEvents((event) => {
      if (event.call_id !== callIdRef.current) return;

      if (event.type === 'call_answered') {
        markConnected();
        return;
      }

      if (event.type === 'call_missed') {
        void finishCall(event.reason || 'missed', 'User did not answer');
      }

      if (event.type === 'call_declined') {
        void finishCall('declined', 'User Busy');
      }

      if (event.type === 'call_ended') {
        void finishCall('ended_by_user', 'The other party ended the call');
      }
    });

    return () => {
      unsubscribe();
    };
  }, [finishCall, markConnected, params.isIncoming]);

  const hangUp = () => {
    void finishCall('ended_by_user');
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    engineRef.current?.muteLocalAudioStream(nextMuted);
    setMuted(nextMuted);
  };

  const toggleSpeaker = () => {
    const nextSpeaker = !speakerOn;
    engineRef.current?.setEnableSpeakerphone(nextSpeaker);
    setSpeakerOn(nextSpeaker);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.statusContainer}>
          <Ionicons name="radio" size={16} color={colors.textLight} />
          <Text style={styles.statusText}>{statusText}</Text>
        </View>

        <View style={styles.avatarOuterRing}>
          <View style={styles.avatarInnerRing}>
            <View style={styles.avatar}>
              <Text style={styles.avatarInitials}>
                {(displayName || '?').charAt(0).toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.title} numberOfLines={2}>
          {displayName || (params.isIncoming ? 'Incoming call' : 'Audio call')}
        </Text>
        <Text style={styles.subtitle}>
          {callState === 'connected'
            ? remoteUsers.length > 0
              ? 'Active audio connection'
              : 'Waiting for remote response'
            : callState === 'ringing'
              ? 'Ringing contact...'
              : callState === 'initiating'
                ? 'Connecting RTC network...'
                : 'Call completed'}
        </Text>

        <View style={styles.controls}>
          <View style={styles.controlWrapper}>
            <TouchableOpacity 
              style={[styles.controlButton, muted && styles.controlButtonActive]} 
              onPress={toggleMute}
              accessibilityLabel={muted ? "Unmute mic" : "Mute mic"}
            >
              <Ionicons 
                name={muted ? 'mic-off' : 'mic'} 
                size={24} 
                color={muted ? colors.white : colors.primary} 
              />
            </TouchableOpacity>
            <Text style={styles.controlText}>{muted ? 'Muted' : 'Mute'}</Text>
          </View>

          <View style={styles.controlWrapper}>
            <TouchableOpacity 
              style={[styles.controlButton, styles.hangupButton]} 
              onPress={hangUp}
              accessibilityLabel="Hang up call"
            >
              <Ionicons name="call" size={28} color={colors.white} style={styles.hangupIcon} />
            </TouchableOpacity>
            <Text style={[styles.controlText, { color: colors.emergency }]}>End Call</Text>
          </View>

          <View style={styles.controlWrapper}>
            <TouchableOpacity 
              style={[styles.controlButton, speakerOn && styles.controlButtonActive]} 
              onPress={toggleSpeaker}
              accessibilityLabel={speakerOn ? "Turn speaker off" : "Turn speaker on"}
            >
              <Ionicons 
                name={speakerOn ? 'volume-high' : 'volume-low'} 
                size={24} 
                color={speakerOn ? colors.white : colors.primary} 
              />
            </TouchableOpacity>
            <Text style={styles.controlText}>{speakerOn ? 'Speaker' : 'Handset'}</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 61, 99, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginTop: 20,
  },
  statusText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  avatarOuterRing: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(179, 207, 229, 0.25)', // Faded soft blue
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInnerRing: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(179, 207, 229, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.cardLight, // Dominant Surface #B3CFE5
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
  },
  avatarInitials: {
    fontSize: 48,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    marginTop: -8,
    marginBottom: 40,
  },
  controls: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  controlWrapper: {
    alignItems: 'center',
    gap: 8,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  controlButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  hangupButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.emergency,
    borderColor: colors.emergency,
    shadowColor: colors.emergency,
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  hangupIcon: {
    transform: [{ rotate: '135deg' }],
  },
  controlText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
