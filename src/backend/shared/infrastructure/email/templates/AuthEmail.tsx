import * as React from 'react';

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from 'react-email';

/** What one e-mail says, in one language. */
interface AuthEmailText {
  title: string;
  intro: string;
  button: string;
  /** Under the button: how long the link lasts, what to do if the person didn't ask for it. */
  note: string;
  footer: string;
}

/**
 * The site's header, dice and name in Cinzel, as one image: mail apps load no web fonts. Always
 * production's address (a mail app can't reach a local one, and the bare domain redirects). Sent
 * e-mails keep asking for it: never remove or rename the file.
 */
const LOGO_URL = 'https://www.rpgworldapp.com/logo/email-header.png';

interface AuthEmailProps {
  locale: string;
  subject: string;
  text: AuthEmailText;
  link: string;
}

/** The layout of every e-mail the app sends: one message and one button. */
export function AuthEmail({ locale, subject, text, link }: AuthEmailProps) {
  return (
    <Html lang={locale}>
      <Head>
        {/* The card is light on purpose: keeps mail apps from guessing a dark version of it */}
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{subject}</Preview>
      <Body style={main}>
        {/* Outlook ignores max-width and reads the attribute; the others follow the style */}
        <Container width={500} style={card}>
          <Img src={LOGO_URL} alt="RPG World" width={233} height={52} style={brand} />
          <Section style={content}>
            <Heading style={title}>{text.title}</Heading>
            <Text style={paragraph}>{text.intro}</Text>
            <Button style={button} href={link}>
              {text.button}
            </Button>
            <Text style={note}>{text.note}</Text>
          </Section>
          <Text style={footer}>{text.footer}</Text>
        </Container>
      </Body>
    </Html>
  );
}

// Mail apps read neither the app's CSS variables nor its fonts: the light theme's colors, written out
const main = {
  backgroundColor: '#f4f4f5',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  margin: '0',
  padding: '40px 16px',
};

const card = {
  backgroundColor: '#ffffff',
  border: '1px solid #e4e4e7',
  borderRadius: '8px',
  maxWidth: '500px',
  overflow: 'hidden',
  width: '100%',
};

// The style is also the name's when the mail app blocks images and shows the alt text
const brand = {
  color: '#663399',
  fontFamily: 'Georgia, serif',
  fontSize: '24px',
  fontWeight: '700',
  lineHeight: '52px',
  margin: '25px auto 0',
  textAlign: 'center' as const,
};

const content = { padding: '24px 30px 30px', textAlign: 'center' as const };

const title = {
  color: '#18181b',
  // Mail apps don't load the site's Cinzel: the same fallback the site has
  fontFamily: 'Cinzel, Georgia, serif',
  fontSize: '22px',
  fontWeight: '600',
  lineHeight: '28px',
  margin: '0 0 15px',
};

const paragraph = { color: '#52525b', fontSize: '16px', lineHeight: '24px', margin: '0 0 30px' };

const button = {
  backgroundColor: '#663399',
  borderRadius: '6px',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: '600',
  padding: '14px 32px',
  textDecoration: 'none',
};

const note = { color: '#52525b', fontSize: '14px', lineHeight: '21px', margin: '32px 0 0' };

const footer = {
  backgroundColor: '#fafafa',
  borderTop: '1px solid #e4e4e7',
  color: '#52525b',
  fontSize: '12px',
  margin: '0',
  padding: '15px',
  textAlign: 'center' as const,
};
